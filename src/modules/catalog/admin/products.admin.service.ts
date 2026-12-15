import { Injectable } from '@nestjs/common';
import {
  ConflictException,
  NotFoundException,
  ValidationException,
  type ErrorDetail,
} from '../../../common/errors/app.exception.js';
import { ErrorCode } from '../../../common/errors/error-codes.js';
import { PaginatedResult } from '../../../common/http/pagination.js';
import { SqlDb, type SqlRunner } from '../../../database/sql-db.js';
import { refreshDerived } from '../persistence/derived.js';
import { defined, inUse, lockRow, toApi, updateRow } from './admin.helpers.js';
import type { EngravingDto } from './dto/json-shapes.dto.js';
import type {
  CreateProductDto,
  ProductListQueryDto,
  PutStepsDto,
  UpdateProductDto,
} from './dto/product.dto.js';

const JSON_COLUMNS = ['seo', 'details', 'media', 'plp', 'engraving'] as const;

/** Products, their configurator steps and their lifecycle (draft → active → archived). */
@Injectable()
export class ProductsAdminService {
  constructor(private readonly db: SqlDb) {}

  async list(q: ProductListQueryDto) {
    const params: unknown[] = [];
    const p = (v: unknown) => {
      params.push(v);
      return `$${params.length}`;
    };
    const where: string[] = [];
    if (q.status) where.push(`status = ${p(q.status)}::product_status`);
    if (q.q) {
      const like = p(`%${q.q}%`);
      where.push(
        `(code ILIKE ${like} OR slug ILIKE ${like} OR name ILIKE ${like} OR title ILIKE ${like})`,
      );
    }
    const from = `FROM products ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
    const countParams = [...params];
    const rows = await this.db.query(
      `SELECT id, code, slug, name, title, status, base_price, currency, from_price, variant_count, plp_sort_rank, published_at, created_at, updated_at
         ${from} ORDER BY plp_sort_rank, code LIMIT ${p(q.pageSize)} OFFSET ${p((q.page - 1) * q.pageSize)}`,
      params,
    );
    const [{ total }] = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total ${from}`,
      countParams,
    );
    return new PaginatedResult(
      rows.map((r) => toApi(r)),
      total,
      q,
    );
  }

  /** The full product with its steps (each step names its part type). */
  async get(id: number) {
    const [row] = await this.db.query('SELECT * FROM products WHERE id = $1', [
      id,
    ]);
    if (!row) throw new NotFoundException('Product', id);
    const steps = await this.db.query(
      `SELECT s.part_type_id, t.code AS part_type, t.name AS part_type_name, s.label, s.group_by, s.sort_order,
              EXISTS (SELECT 1 FROM variant_parts vp WHERE vp.product_id = s.product_id AND vp.part_type_id = s.part_type_id) AS in_use
         FROM product_steps s JOIN part_types t ON t.id = s.part_type_id WHERE s.product_id = $1 ORDER BY s.sort_order`,
      [id],
    );
    return { ...toApi(row), steps: steps.map((s) => toApi(s)) };
  }

  async create(dto: CreateProductDto) {
    checkEngraving(dto.engraving);
    const [row] = await this.db.query(
      `INSERT INTO products (code, slug, name, title, base_price, currency, plp_sort_rank, lead_time_weeks, engraved_lead_time_weeks,
                             seo, details, media, plp, engraving)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb) RETURNING id`,
      [
        dto.code,
        dto.slug,
        dto.name,
        dto.title,
        dto.basePrice,
        dto.currency ?? 'GBP',
        dto.plpSortRank ?? 0,
        dto.leadTimeWeeks ?? 4,
        dto.engravedLeadTimeWeeks ?? 6,
        JSON.stringify(dto.seo ?? {}),
        JSON.stringify(dto.details ?? {}),
        JSON.stringify(dto.media ?? {}),
        JSON.stringify(dto.plp ?? {}),
        dto.engraving ? JSON.stringify(dto.engraving) : null,
      ],
    );
    return this.get(row.id);
  }

  /** A new base price changes the price of every build without its own price, so the derived data is refreshed. */
  async update(id: number, dto: UpdateProductDto) {
    checkEngraving(dto.engraving);
    await this.db.transaction(async (run) => {
      await updateRow(
        run,
        'products',
        { id },
        defined({
          slug: dto.slug,
          name: dto.name,
          title: dto.title,
          base_price: dto.basePrice,
          currency: dto.currency,
          plp_sort_rank: dto.plpSortRank,
          lead_time_weeks: dto.leadTimeWeeks,
          engraved_lead_time_weeks: dto.engravedLeadTimeWeeks,
          seo: dto.seo,
          details: dto.details,
          media: dto.media,
          plp: dto.plp,
          engraving: dto.engraving,
        }),
        dto.updatedAt,
        JSON_COLUMNS,
      );
      if (dto.basePrice !== undefined) await refreshDerived(run, id);
    });
    return this.get(id);
  }

  /**
   * Replaces the steps. Removing a step that builds use is 409 REFERENCE_IN_USE; adding a step to a product that
   * already has builds is 409 STEP_ADD_WITH_VARIANTS (every build would lack that part). Labels and order can change.
   */
  async putSteps(id: number, dto: PutStepsDto) {
    const problems: ErrorDetail[] = [];
    const seenType = new Set<number>();
    const seenOrder = new Set<number>();
    dto.steps.forEach((s, i) => {
      if (seenType.has(s.partTypeId))
        problems.push({
          field: `steps[${i}].partTypeId`,
          message: 'each part type can be a step only once',
        });
      if (seenOrder.has(s.sortOrder))
        problems.push({
          field: `steps[${i}].sortOrder`,
          message: 'each step needs its own sortOrder',
        });
      seenType.add(s.partTypeId);
      seenOrder.add(s.sortOrder);
    });
    if (problems.length) throw new ValidationException(problems);

    await this.db.transaction(async (run) => {
      await updateRow(run, 'products', { id }, {}, dto.updatedAt);
      const { rows: current } = await run(
        'SELECT part_type_id FROM product_steps WHERE product_id = $1',
        [id],
      );
      const existing = new Set(current.map((r) => r.part_type_id as number));
      const removed = [...existing].filter((t) => !seenType.has(t));
      const added = dto.steps.filter((s) => !existing.has(s.partTypeId));

      if (removed.length) {
        const { rows } = await run(
          `SELECT DISTINCT v.sku FROM variant_parts vp JOIN variants v ON v.id = vp.variant_id
            WHERE vp.product_id = $1 AND vp.part_type_id = ANY($2::int[]) ORDER BY v.sku`,
          [id, removed],
        );
        if (rows.length)
          throw inUse(
            'Builds use a step you removed',
            rows.map((r) => r.sku as string),
            rows.length,
          );
        await run(
          'DELETE FROM product_steps WHERE product_id = $1 AND part_type_id = ANY($2::int[])',
          [id, removed],
        );
      }
      if (added.length) {
        const { rows } = await run(
          'SELECT count(*)::int AS n FROM variants WHERE product_id = $1',
          [id],
        );
        if (rows[0].n > 0)
          throw new ConflictException(
            `A step cannot be added while the product has builds (${rows[0].n}); each build would lack that part`,
            ErrorCode.STEP_ADD_WITH_VARIANTS,
          );
      }
      // product_steps_order_uq is deferred, so swapping two sort orders is fine within the transaction
      for (const s of dto.steps) {
        if (existing.has(s.partTypeId))
          await run(
            'UPDATE product_steps SET label = $3, group_by = $4, sort_order = $5 WHERE product_id = $1 AND part_type_id = $2',
            [id, s.partTypeId, s.label, s.groupBy ?? null, s.sortOrder],
          );
        else
          await run(
            'INSERT INTO product_steps (product_id, part_type_id, label, group_by, sort_order) VALUES ($1, $2, $3, $4, $5)',
            [id, s.partTypeId, s.label, s.groupBy ?? null, s.sortOrder],
          );
      }
    });
    return this.get(id);
  }

  /** draft | archived → active, when the product can be sold (api-design.md §3). Sets publishedAt the first time. */
  async publish(id: number) {
    await this.db.transaction(async (run) => {
      const p = await lockRow(run, 'products', id);
      const missing = await publishBlockers(run, p);
      if (missing.length)
        throw new ConflictException(
          'The product cannot be published yet',
          ErrorCode.PRODUCT_NOT_PUBLISHABLE,
          [{ message: missing.join('; '), missing }],
        );
      await run(
        `UPDATE products SET status = 'active', published_at = coalesce(published_at, now()), updated_at = now() WHERE id = $1`,
        [id],
      );
    });
    return this.get(id);
  }

  /** Takes the product off the storefront; it can be published again later. */
  async archive(id: number) {
    await this.db.transaction(async (run) => {
      await lockRow(run, 'products', id);
      await run(
        `UPDATE products SET status = 'archived', updated_at = now() WHERE id = $1`,
        [id],
      );
    });
    return this.get(id);
  }

  /** Only draft or archived products; their steps and builds go with them. */
  remove(id: number): Promise<void> {
    return this.db.transaction(async (run) => {
      const p = await lockRow(run, 'products', id);
      if (p.status === 'active')
        throw new ConflictException(
          'Archive the product before deleting it; it is on the storefront',
          ErrorCode.PRODUCT_ACTIVE,
        );
      await run('DELETE FROM products WHERE id = $1', [id]);
    });
  }
}

async function publishBlockers(
  run: SqlRunner,
  p: Record<string, unknown>,
): Promise<string[]> {
  const { rows } = await run(
    `SELECT (SELECT count(*) FROM product_steps WHERE product_id = $1)::int AS steps,
            (SELECT count(*) FROM variants WHERE product_id = $1 AND status = 'active')::int AS active_builds,
            EXISTS (SELECT 1 FROM variants WHERE product_id = $1 AND is_default AND status = 'active') AS active_default`,
    [p.id],
  );
  const c = rows[0];
  const missing: string[] = [];
  if (!c.steps) missing.push('at least one step');
  if (!c.active_builds) missing.push('at least one active build');
  if (!c.active_default) missing.push('an active default build');
  if (!p.slug || !p.title) missing.push('slug and title');
  return missing;
}

/** Engraving rules beyond the DTO: unique codes, fonts that exist, a default font the location offers, a valid charset. */
function checkEngraving(e: EngravingDto | null | undefined): void {
  if (!e) return;
  const problems: ErrorDetail[] = [];
  const fonts = new Set<string>();
  e.fonts.forEach((f, i) => {
    if (fonts.has(f.code))
      problems.push({
        field: `engraving.fonts[${i}].code`,
        message: `font ${f.code} is listed twice`,
      });
    fonts.add(f.code);
  });
  const locations = new Set<string>();
  e.locations.forEach((l, i) => {
    const at = `engraving.locations[${i}]`;
    if (locations.has(l.code))
      problems.push({
        field: `${at}.code`,
        message: `location ${l.code} is listed twice`,
      });
    locations.add(l.code);
    for (const f of l.fonts)
      if (!fonts.has(f))
        problems.push({
          field: `${at}.fonts`,
          message: `${f} is not one of the engraving fonts`,
        });
    if (!l.fonts.includes(l.defaultFont))
      problems.push({
        field: `${at}.defaultFont`,
        message: 'defaultFont must be one of the location fonts',
      });
    if (l.charset !== undefined) {
      try {
        new RegExp(l.charset, 'u');
      } catch {
        problems.push({
          field: `${at}.charset`,
          message: 'charset is not a valid regular expression',
        });
      }
    }
  });
  if (problems.length) throw new ValidationException(problems);
}
