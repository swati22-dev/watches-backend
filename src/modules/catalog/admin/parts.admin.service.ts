import { Injectable } from '@nestjs/common';
import { NotFoundException } from '../../../common/errors/app.exception.js';
import { PaginatedResult } from '../../../common/http/pagination.js';
import { SqlDb, type SqlRunner } from '../../../database/sql-db.js';
import { refreshDerived } from '../persistence/derived.js';
import { defined, inUse, lockRow, toApi, updateRow } from './admin.helpers.js';
import type {
  CreatePartDto,
  CreatePartValueDto,
  PartListQueryDto,
  UpdatePartDto,
  UpdatePartValueDto,
} from './dto/part.dto.js';

const VALUE_SELECT = `
  SELECT v.*, pa.code || '.' || v.code AS key,
         (SELECT count(*) FROM variant_parts vp WHERE vp.part_value_id = v.id)::int AS build_count
    FROM part_values v JOIN parts pa ON pa.id = v.part_id`;

/** Parts (e.g. Apex Dial) and their options (part values, e.g. blue-steel). */
@Injectable()
export class PartsAdminService {
  constructor(private readonly db: SqlDb) {}

  async list(q: PartListQueryDto) {
    const params: unknown[] = [];
    const p = (v: unknown) => {
      params.push(v);
      return `$${params.length}`;
    };
    const where: string[] = [];
    if (q.partType) where.push(`t.code = ${p(q.partType)}`);
    if (q.isActive !== undefined) where.push(`pa.is_active = ${p(q.isActive)}`);
    if (q.q) {
      const like = p(`%${q.q}%`);
      where.push(`(pa.code ILIKE ${like} OR pa.name ILIKE ${like})`);
    }
    const from = `FROM parts pa JOIN part_types t ON t.id = pa.part_type_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
    const countParams = [...params];
    const rows = await this.db.query(
      `SELECT pa.*, t.code AS part_type, (SELECT count(*) FROM part_values v WHERE v.part_id = pa.id)::int AS value_count
         ${from} ORDER BY t.sort_order, pa.sort_order, pa.code LIMIT ${p(q.pageSize)} OFFSET ${p((q.page - 1) * q.pageSize)}`,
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

  /** The part with its options; each option says how many builds use it. */
  async get(id: number) {
    const [part] = await this.db.query(
      'SELECT pa.*, t.code AS part_type FROM parts pa JOIN part_types t ON t.id = pa.part_type_id WHERE pa.id = $1',
      [id],
    );
    if (!part) throw new NotFoundException('Part', id);
    const values = await this.db.query(
      `${VALUE_SELECT} WHERE v.part_id = $1 ORDER BY v.sort_order, v.code`,
      [id],
    );
    return { ...toApi(part), values: values.map((v) => toApi(v)) };
  }

  async create(dto: CreatePartDto) {
    const [row] = await this.db.query(
      `INSERT INTO parts (part_type_id, code, name, description, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        dto.partTypeId,
        dto.code,
        dto.name,
        dto.description ?? null,
        dto.sortOrder ?? 0,
        dto.isActive ?? true,
      ],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: UpdatePartDto) {
    await this.db.transaction((run) =>
      updateRow(
        run,
        'parts',
        { id },
        defined({
          name: dto.name,
          description: dto.description,
          sort_order: dto.sortOrder,
          is_active: dto.isActive,
        }),
        dto.updatedAt,
      ),
    );
    return this.get(id);
  }

  /** Deletes the part and its options, unless a build uses one of them. */
  remove(id: number): Promise<void> {
    return this.db.transaction(async (run) => {
      await lockRow(run, 'parts', id);
      const used = await usedBy(run, 'v.part_id = $1', [id]);
      if (used.total)
        throw inUse(
          'Builds use options of this part; set isActive to false to hide it instead',
          used.skus,
          used.total,
        );
      await run('DELETE FROM parts WHERE id = $1', [id]);
    });
  }

  async createValue(partId: number, dto: CreatePartValueDto) {
    const [part] = await this.db.query(
      'SELECT id, part_type_id FROM parts WHERE id = $1',
      [partId],
    );
    if (!part) throw new NotFoundException('Part', partId);
    const [row] = await this.db.query(
      `INSERT INTO part_values (part_id, part_type_id, code, label, display_name, description, attributes, swatch_url, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10) RETURNING id`,
      [
        partId,
        part.part_type_id,
        dto.code,
        dto.label,
        dto.displayName,
        dto.description ?? null,
        JSON.stringify(dto.attributes ?? {}),
        dto.swatchUrl ?? null,
        dto.sortOrder ?? 0,
        dto.isActive ?? true,
      ],
    );
    return this.getValue(partId, row.id);
  }

  /** Changing attributes changes the listing filters of every product that uses the option, so those are refreshed too. */
  async updateValue(partId: number, valueId: number, dto: UpdatePartValueDto) {
    await this.db.transaction(async (run) => {
      await updateRow(
        run,
        'part_values',
        { id: valueId, extra: 'part_id = $3', extraParams: [partId] },
        defined({
          label: dto.label,
          display_name: dto.displayName,
          description: dto.description,
          attributes: dto.attributes,
          swatch_url: dto.swatchUrl,
          sort_order: dto.sortOrder,
          is_active: dto.isActive,
        }),
        dto.updatedAt,
        ['attributes'],
      );
      if (dto.attributes) {
        const { rows } = await run(
          'SELECT DISTINCT product_id FROM variant_parts WHERE part_value_id = $1',
          [valueId],
        );
        for (const r of rows) await refreshDerived(run, r.product_id);
      }
    });
    return this.getValue(partId, valueId);
  }

  removeValue(partId: number, valueId: number): Promise<void> {
    return this.db.transaction(async (run) => {
      await lockRow(run, 'part_values', valueId, 'part_id = $2', [partId]);
      const used = await usedBy(run, 'v.id = $1', [valueId]);
      if (used.total)
        throw inUse(
          'Builds use this option; set isActive to false to hide it instead',
          used.skus,
          used.total,
        );
      await run('DELETE FROM part_values WHERE id = $1', [valueId]);
    });
  }

  private async getValue(partId: number, valueId: number) {
    const [row] = await this.db.query(
      `${VALUE_SELECT} WHERE v.id = $1 AND v.part_id = $2`,
      [valueId, partId],
    );
    if (!row) throw new NotFoundException('Option', valueId);
    return toApi(row);
  }
}

/** SKUs of builds that use part values matching `cond` (alias v = part_values): first 20 and the total. */
async function usedBy(
  run: SqlRunner,
  cond: string,
  params: unknown[],
): Promise<{ skus: string[]; total: number }> {
  const { rows } = await run(
    `SELECT b.sku, count(*) OVER ()::int AS total FROM variants b
      WHERE EXISTS (SELECT 1 FROM variant_parts vp JOIN part_values v ON v.id = vp.part_value_id
                     WHERE vp.variant_id = b.id AND ${cond})
      ORDER BY b.sku LIMIT 20`,
    params,
  );
  return {
    skus: rows.map((r) => r.sku as string),
    total: (rows[0]?.total as number) ?? 0,
  };
}
