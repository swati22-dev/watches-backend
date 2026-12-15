import { Injectable } from '@nestjs/common';
import { NotFoundException } from '../../../common/errors/app.exception.js';
import { ErrorCode } from '../../../common/errors/error-codes.js';
import { PaginatedResult } from '../../../common/http/pagination.js';
import { SqlDb, type SqlRunner } from '../../../database/sql-db.js';
import { refreshDerived } from '../persistence/derived.js';
import { combinationKey } from '../persistence/variant.entity.js';
import {
  defined,
  lockRow,
  toApi,
  unprocessable,
  updateRow,
} from './admin.helpers.js';
import type {
  BulkVariantsDto,
  CreateVariantDto,
  UpdateVariantDto,
  VariantListQueryDto,
} from './dto/variant.dto.js';
import {
  type Pick,
  type SelectionProblem,
  SelectionResolver,
} from './selection.js';

const VARIANT_SELECT = `
  SELECT v.*, coalesce(v.price, p.base_price) AS effective_price, p.currency,
         (SELECT json_object_agg(t.code, pa.code || '.' || pv.code ORDER BY s.sort_order)
            FROM variant_parts vp
            JOIN part_types t     ON t.id = vp.part_type_id
            JOIN part_values pv   ON pv.id = vp.part_value_id
            JOIN parts pa         ON pa.id = pv.part_id
            JOIN product_steps s  ON s.product_id = vp.product_id AND s.part_type_id = vp.part_type_id
           WHERE vp.variant_id = v.id) AS selection
    FROM variants v JOIN products p ON p.id = v.product_id`;

/**
 * Builds (variants). Every write keeps `combination_key`, the `variant_parts` rows, the single default and the derived
 * product data (from price, build count, filter sets) right in one transaction (ADR-006, ADR-008, ADR-014).
 */
@Injectable()
export class VariantsAdminService {
  constructor(private readonly db: SqlDb) {}

  async list(productId: number, q: VariantListQueryDto) {
    await this.productExists(productId);
    const params: unknown[] = [productId];
    const p = (v: unknown) => {
      params.push(v);
      return `$${params.length}`;
    };
    const where = ['v.product_id = $1'];
    if (q.status) where.push(`v.status = ${p(q.status)}::variant_status`);
    if (q.featured !== undefined)
      where.push(`v.is_featured = ${p(q.featured)}`);
    if (q.q) where.push(`v.sku ILIKE ${p(`%${q.q}%`)}`);
    const countParams = [...params];
    const rows = await this.db.query(
      `${VARIANT_SELECT} WHERE ${where.join(' AND ')} ORDER BY v.is_default DESC, v.sku LIMIT ${p(q.pageSize)} OFFSET ${p((q.page - 1) * q.pageSize)}`,
      params,
    );
    const [{ total }] = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM variants v WHERE ${where.join(' AND ')}`,
      countParams,
    );
    return new PaginatedResult(
      rows.map((r) => toApi(r)),
      total,
      q,
    );
  }

  async get(id: number) {
    const [row] = await this.db.query(`${VARIANT_SELECT} WHERE v.id = $1`, [
      id,
    ]);
    if (!row) throw new NotFoundException('Build', id);
    return toApi(row);
  }

  async create(productId: number, dto: CreateVariantDto) {
    const id = await this.db.transaction(async (run) => {
      await lockRow(run, 'products', productId);
      const resolver = await SelectionResolver.load(run, productId, [
        dto.selection,
      ]);
      const picks = assertSelection(resolver.resolve(dto.selection));
      if (dto.isDefault) await clearDefault(run, productId);
      const newId = await insertVariant(run, productId, dto, picks);
      await refreshDerived(run, productId);
      return newId;
    });
    return this.get(id);
  }

  /**
   * Up to 500 builds, all or nothing. Every item is checked before anything is written; the error lists each failing
   * item by index (selection, SKU or combination already used, duplicates within the batch, two defaults, featured without rank).
   */
  async bulkCreate(productId: number, dto: BulkVariantsDto) {
    return this.db.transaction(async (run) => {
      await lockRow(run, 'products', productId);
      const resolver = await SelectionResolver.load(
        run,
        productId,
        dto.variants.map((v) => v.selection),
      );
      const problems: {
        index: number;
        field: string;
        reason: string;
        message: string;
      }[] = [];
      const resolved = dto.variants.map((v, index) => {
        const r = resolver.resolve(v.selection);
        for (const p of r.problems) problems.push({ index, ...p });
        return r.problems.length ? null : r.picks;
      });

      const skus = dto.variants.map((v) => v.sku);
      const keys = resolved.map((picks) =>
        picks ? combinationKey(picks) : null,
      );
      const [takenSkus, takenKeys] = await Promise.all([
        run('SELECT sku FROM variants WHERE sku = ANY($1::text[])', [skus]),
        run(
          'SELECT combination_key FROM variants WHERE product_id = $1 AND combination_key = ANY($2::text[])',
          [productId, keys.filter(Boolean)],
        ),
      ]);
      const skuTaken = new Set(takenSkus.rows.map((r) => r.sku as string));
      const keyTaken = new Set(
        takenKeys.rows.map((r) => r.combination_key as string),
      );
      const firstSku = new Map<string, number>();
      const firstKey = new Map<string, number>();
      dto.variants.forEach((v, index) => {
        if (skuTaken.has(v.sku))
          problems.push({
            index,
            field: 'sku',
            reason: 'SKU_EXISTS',
            message: `${v.sku} already exists`,
          });
        else if (firstSku.has(v.sku))
          problems.push({
            index,
            field: 'sku',
            reason: 'DUPLICATE_IN_BATCH',
            message: `${v.sku} is also item ${firstSku.get(v.sku)}`,
          });
        else firstSku.set(v.sku, index);
        const key = keys[index];
        if (key && keyTaken.has(key))
          problems.push({
            index,
            field: 'selection',
            reason: 'COMBINATION_EXISTS',
            message: 'the product already has a build with these options',
          });
        else if (key && firstKey.has(key))
          problems.push({
            index,
            field: 'selection',
            reason: 'DUPLICATE_IN_BATCH',
            message: `same options as item ${firstKey.get(key)}`,
          });
        else if (key) firstKey.set(key, index);
        if (v.isFeatured && (v.plpRank === undefined || v.plpRank === null))
          problems.push({
            index,
            field: 'plpRank',
            reason: 'FEATURED_WITHOUT_RANK',
            message: 'a featured build needs a listing rank',
          });
      });
      const defaults = dto.variants.flatMap((v, i) => (v.isDefault ? [i] : []));
      for (const index of defaults.slice(1))
        problems.push({
          index,
          field: 'isDefault',
          reason: 'TWO_DEFAULTS',
          message: `item ${defaults[0]} is already the default`,
        });

      if (problems.length)
        throw unprocessable(
          ErrorCode.BULK_INVALID,
          `${new Set(problems.map((p) => p.index)).size} of ${dto.variants.length} builds cannot be created; nothing was saved`,
          problems.sort((a, b) => a.index - b.index),
        );

      if (defaults.length) await clearDefault(run, productId);
      for (const [i, v] of dto.variants.entries())
        await insertVariant(run, productId, v, resolved[i]!);
      await refreshDerived(run, productId);
      return {
        created: dto.variants.length,
        ...(await derivedSummary(run, productId)),
      };
    });
  }

  /** SKU never changes. A new selection rewrites the build's parts; isDefault: true takes the default from the old one. */
  async update(id: number, dto: UpdateVariantDto) {
    await this.db.transaction(async (run) => {
      const current = await lockRow(run, 'variants', id);
      const productId = current.product_id as number;
      let picks: Pick[] | undefined;
      if (dto.selection) {
        const resolver = await SelectionResolver.load(run, productId, [
          dto.selection,
        ]);
        picks = assertSelection(resolver.resolve(dto.selection));
      }
      if (dto.isDefault && !current.is_default)
        await clearDefault(run, productId);
      await updateRow(
        run,
        'variants',
        { id },
        defined({
          combination_key: picks && combinationKey(picks),
          price: dto.price,
          status: dto.status,
          is_default: dto.isDefault,
          is_featured: dto.isFeatured,
          plp_rank: dto.plpRank,
          card_title: dto.cardTitle,
          media: dto.media,
          source: dto.source,
        }),
        dto.updatedAt,
        ['media', 'source'],
      );
      if (picks) {
        await run('DELETE FROM variant_parts WHERE variant_id = $1', [id]);
        await insertParts(run, id, productId, picks);
      }
      await refreshDerived(run, productId);
    });
    return this.get(id);
  }

  remove(id: number): Promise<void> {
    return this.db.transaction(async (run) => {
      const v = await lockRow(run, 'variants', id);
      await run('DELETE FROM variants WHERE id = $1', [id]);
      await refreshDerived(run, v.product_id as number);
    });
  }

  /** Rebuilds from price, build count and filter sets (e.g. after data was changed outside the API). */
  recalculate(productId: number) {
    return this.db.transaction(async (run) => {
      await lockRow(run, 'products', productId);
      await refreshDerived(run, productId);
      return derivedSummary(run, productId);
    });
  }

  private async productExists(id: number): Promise<void> {
    const rows = await this.db.query('SELECT 1 FROM products WHERE id = $1', [
      id,
    ]);
    if (!rows.length) throw new NotFoundException('Product', id);
  }
}

function assertSelection(r: {
  picks: Pick[];
  problems: SelectionProblem[];
}): Pick[] {
  if (!r.problems.length) return r.picks;
  const missing = r.problems.filter((p) => p.reason === 'MISSING_STEP');
  if (missing.length === r.problems.length)
    throw unprocessable(
      ErrorCode.INCOMPLETE_VARIANT,
      'Every step of the product needs an option',
      r.problems,
    );
  throw unprocessable(
    ErrorCode.INVALID_SELECTION,
    'The selection does not fit this product',
    r.problems,
  );
}

async function clearDefault(run: SqlRunner, productId: number): Promise<void> {
  await run(
    'UPDATE variants SET is_default = false, updated_at = now() WHERE product_id = $1 AND is_default',
    [productId],
  );
}

async function insertVariant(
  run: SqlRunner,
  productId: number,
  v: CreateVariantDto,
  picks: Pick[],
): Promise<number> {
  const { rows } = await run(
    `INSERT INTO variants (product_id, sku, combination_key, status, price, is_default, is_featured, plp_rank, card_title, media, source)
     VALUES ($1, $2, $3, $4::variant_status, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb) RETURNING id`,
    [
      productId,
      v.sku,
      combinationKey(picks),
      v.status ?? 'active',
      v.price ?? null,
      v.isDefault ?? false,
      v.isFeatured ?? false,
      v.plpRank ?? null,
      v.cardTitle ?? null,
      JSON.stringify(v.media ?? {}),
      v.source ? JSON.stringify(v.source) : null,
    ],
  );
  const id = rows[0].id as number;
  await insertParts(run, id, productId, picks);
  return id;
}

async function insertParts(
  run: SqlRunner,
  variantId: number,
  productId: number,
  picks: Pick[],
): Promise<void> {
  const values = picks
    .map((_, i) => `($1, $2, $${3 + i * 2}, $${4 + i * 2})`)
    .join(', ');
  await run(
    `INSERT INTO variant_parts (variant_id, product_id, part_type_id, part_value_id) VALUES ${values}`,
    [
      variantId,
      productId,
      ...picks.flatMap((p) => [p.partTypeId, p.partValueId]),
    ],
  );
}

async function derivedSummary(run: SqlRunner, productId: number) {
  const { rows } = await run(
    `SELECT p.from_price, p.variant_count, (SELECT count(*) FROM product_facet_sets f WHERE f.product_id = p.id)::int AS facet_sets
       FROM products p WHERE p.id = $1`,
    [productId],
  );
  return toApi<{
    fromPrice: string | null;
    variantCount: number;
    facetSets: number;
  }>(rows[0]);
}
