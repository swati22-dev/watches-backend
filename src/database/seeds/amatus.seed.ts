import {
  refreshDerived,
  type SqlRunner,
} from '../../modules/catalog/persistence/derived.js';
import { combinationKey } from '../../modules/catalog/persistence/variant.entity.js';
import { AMATUS, amatusBuilds, PART_TYPES, PARTS } from './amatus.data.js';

export interface SeedResult {
  productId: number;
  variantsCreated: number;
}

/**
 * Loads the Amatus sample catalogue. Idempotent: existing rows (matched by code / SKU) are kept, missing ones added,
 * and the derived data is rebuilt. Runs in one transaction on the given connection.
 */
export async function seedAmatus(run: SqlRunner): Promise<SeedResult> {
  await run('BEGIN');
  try {
    const typeIds = new Map<string, number>();
    for (const t of PART_TYPES) {
      await run(
        'INSERT INTO part_types (code, name, sort_order) VALUES ($1, $2, $3) ON CONFLICT (code) DO NOTHING',
        [t.code, t.name, t.sortOrder],
      );
      typeIds.set(
        t.code,
        Number(
          (await run('SELECT id FROM part_types WHERE code = $1', [t.code]))
            .rows[0].id,
        ),
      );
    }

    /** option key → { partTypeId, partValueId } */
    const options = new Map<
      string,
      { partTypeId: number; partValueId: number }
    >();
    for (const [i, p] of PARTS.entries()) {
      const partTypeId = typeIds.get(p.partType)!;
      await run(
        'INSERT INTO parts (part_type_id, code, name, sort_order) VALUES ($1, $2, $3, $4) ON CONFLICT (code) DO NOTHING',
        [partTypeId, p.code, p.name, i + 1],
      );
      const partId = Number(
        (await run('SELECT id FROM parts WHERE code = $1', [p.code])).rows[0]
          .id,
      );
      for (const [j, v] of p.values.entries()) {
        await run(
          `INSERT INTO part_values (part_id, part_type_id, code, label, display_name, description, attributes, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (part_id, code) DO NOTHING`,
          [
            partId,
            partTypeId,
            v.code,
            v.label,
            v.displayName,
            v.description ?? null,
            JSON.stringify(v.attributes),
            j + 1,
          ],
        );
        const valueId = Number(
          (
            await run(
              'SELECT id FROM part_values WHERE part_id = $1 AND code = $2',
              [partId, v.code],
            )
          ).rows[0].id,
        );
        options.set(`${p.code}.${v.code}`, {
          partTypeId,
          partValueId: valueId,
        });
      }
    }

    const a = AMATUS;
    await run(
      `INSERT INTO products (code, slug, name, title, status, base_price, currency, plp_sort_rank, lead_time_weeks, engraved_lead_time_weeks,
                             seo, details, media, plp, engraving, published_at)
       VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
       ON CONFLICT (code) DO NOTHING`,
      [
        a.code,
        a.slug,
        a.name,
        a.title,
        a.basePrice,
        a.currency,
        a.plpSortRank,
        a.leadTimeWeeks,
        a.engravedLeadTimeWeeks,
        JSON.stringify(a.seo),
        JSON.stringify(a.details),
        JSON.stringify(a.media),
        JSON.stringify(a.plp),
        JSON.stringify(a.engraving),
      ],
    );
    const productId = Number(
      (await run('SELECT id FROM products WHERE code = $1', [a.code])).rows[0]
        .id,
    );
    for (const s of a.steps) {
      // product_steps_order_uq is deferrable, so ON CONFLICT cannot be used here
      await run(
        `INSERT INTO product_steps (product_id, part_type_id, label, group_by, sort_order)
         SELECT $1::integer, $2::integer, $3, $4, $5
          WHERE NOT EXISTS (SELECT 1 FROM product_steps WHERE product_id = $1 AND part_type_id = $2)`,
        [productId, typeIds.get(s.partType)!, s.label, s.groupBy, s.sortOrder],
      );
    }

    let variantsCreated = 0;
    for (const b of amatusBuilds()) {
      const picks = Object.values(b.selection).map((key) => options.get(key)!);
      const media = Object.fromEntries(
        ['front', 'side', 'back'].map((view) => [
          view,
          a.media.renderPattern.replace('{sku}', b.sku).replace('{view}', view),
        ]),
      );
      const { rows } = await run(
        `INSERT INTO variants (product_id, sku, combination_key, is_default, media, source)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (sku) DO NOTHING RETURNING id`,
        [
          productId,
          b.sku,
          combinationKey(picks),
          b.isDefault,
          JSON.stringify(media),
          JSON.stringify({ sheet: b.sheet, column: null }),
        ],
      );
      if (!rows.length) continue;
      variantsCreated++;
      for (const p of picks) {
        await run(
          'INSERT INTO variant_parts (variant_id, product_id, part_type_id, part_value_id) VALUES ($1, $2, $3, $4)',
          [rows[0].id, productId, p.partTypeId, p.partValueId],
        );
      }
    }

    await refreshDerived(run, productId);
    await run('COMMIT');
    return { productId, variantsCreated };
  } catch (err) {
    await run('ROLLBACK');
    throw err;
  }
}
