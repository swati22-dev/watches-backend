import { FACET_FILTERS } from '../catalog.constants.js';

/** Runs one SQL statement: a pg Client, a TypeORM QueryRunner/EntityManager adapter, or PGlite in tests. */
export type SqlRunner = (
  sql: string,
  params?: unknown[],
) => Promise<{ rows: any[] }>;

const KEYS = FACET_FILTERS.map((f) => f.partType);
const ATTRS = FACET_FILTERS.map((f) => f.attribute);

/**
 * Recomputes everything derived from one product's builds (ADR-008, ADR-014):
 * products.from_price + variant_count, and its product_facet_sets rows.
 * Call it inside the same transaction as the write that changed the builds or the base price.
 */
export async function refreshDerived(
  run: SqlRunner,
  productId: number,
): Promise<void> {
  await run(
    `UPDATE products p
        SET from_price    = (SELECT min(coalesce(v.price, p.base_price)) FROM variants v WHERE v.product_id = p.id AND v.status = 'active'),
            variant_count = (SELECT count(*)                            FROM variants v WHERE v.product_id = p.id AND v.status = 'active')
      WHERE p.id = $1`,
    [productId],
  );
  await run('DELETE FROM product_facet_sets WHERE product_id = $1', [
    productId,
  ]);
  await run(
    `WITH f(part_type, attr) AS (SELECT * FROM unnest($2::text[], $3::text[])),
     vf AS (
       SELECT v.id, jsonb_object_agg(f.part_type || '.' || f.attr, pv.attributes ->> f.attr) AS facets
         FROM variants v
         JOIN variant_parts vp ON vp.variant_id = v.id
         JOIN part_values pv   ON pv.id = vp.part_value_id
         JOIN part_types pt    ON pt.id = vp.part_type_id
         JOIN f                ON f.part_type = pt.code AND pv.attributes ? f.attr
        WHERE v.product_id = $1 AND v.status = 'active'
        GROUP BY v.id)
     INSERT INTO product_facet_sets (product_id, facets, build_count)
     SELECT $1, facets, count(*) FROM vf GROUP BY facets`,
    [productId, KEYS, ATTRS],
  );
}

/** Rebuilds the derived data of every product, e.g. after FACET_FILTERS changes. */
export async function refreshAllDerived(run: SqlRunner): Promise<number> {
  const { rows } = await run('SELECT id FROM products ORDER BY id');
  for (const r of rows) await refreshDerived(run, Number(r.id));
  return rows.length;
}
