import { Injectable } from '@nestjs/common';
import { SqlDb } from '../../../database/sql-db.js';
import { defined, inUse, lockRow, toApi, updateRow } from './admin.helpers.js';
import type { CreatePartTypeDto, UpdatePartTypeDto } from './dto/part.dto.js';

/** Part types: the slots of a watch (case, bezel, dial, strap). */
@Injectable()
export class PartTypesAdminService {
  constructor(private readonly db: SqlDb) {}

  async list() {
    const rows = await this.db.query(
      `SELECT t.*, (SELECT count(*) FROM parts p WHERE p.part_type_id = t.id)::int AS part_count
         FROM part_types t ORDER BY t.sort_order, t.code`,
    );
    return rows.map((r) => toApi(r));
  }

  async create(dto: CreatePartTypeDto) {
    const [row] = await this.db.query(
      'INSERT INTO part_types (code, name, sort_order) VALUES ($1, $2, $3) RETURNING *',
      [dto.code, dto.name, dto.sortOrder ?? 0],
    );
    return toApi(row);
  }

  update(id: number, dto: UpdatePartTypeDto) {
    return this.db.transaction(async (run) =>
      toApi(
        await updateRow(
          run,
          'part_types',
          { id },
          defined({ name: dto.name, sort_order: dto.sortOrder }),
          dto.updatedAt,
        ),
      ),
    );
  }

  /** Only when no part and no product step uses it. */
  remove(id: number): Promise<void> {
    return this.db.transaction(async (run) => {
      await lockRow(run, 'part_types', id);
      const { rows } = await run(
        `SELECT 'part ' || code AS name FROM parts WHERE part_type_id = $1
         UNION ALL
         SELECT 'product ' || p.code FROM product_steps s JOIN products p ON p.id = s.product_id WHERE s.part_type_id = $1
         ORDER BY 1`,
        [id],
      );
      if (rows.length)
        throw inUse(
          'This part type is used by parts or product steps',
          rows.map((r) => r.name as string),
          rows.length,
        );
      await run('DELETE FROM part_types WHERE id = $1', [id]);
    });
  }
}
