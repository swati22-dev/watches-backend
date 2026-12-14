import { PGlite } from '@electric-sql/pglite';
import type { QueryRunner } from 'typeorm';
import { refreshDerived } from '../../modules/catalog/persistence/derived.js';
import { CreateCatalog1797230400000 } from '../migrations/1797230400000-CreateCatalog.js';
import { amatusBuilds } from './amatus.data.js';
import { seedAmatus } from './amatus.seed.js';

/** Runs the real migration and seed on PGlite (Postgres compiled to WebAssembly), so no database server is needed. */
describe('CreateCatalog migration + Amatus seed', () => {
  let db: PGlite;
  const run = (sql: string, params?: unknown[]) => db.query<any>(sql, params);
  const migration = new CreateCatalog1797230400000();
  const queryRunner = {
    query: (sql: string) => db.query(sql),
  } as unknown as QueryRunner;
  const one = async (sql: string, params?: unknown[]) =>
    (await run(sql, params)).rows[0];

  beforeAll(async () => {
    db = new PGlite();
    await migration.up(queryRunner);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it('builds 90 distinct SKUs from the matrix, one of them the default', () => {
    const builds = amatusBuilds();
    expect(builds).toHaveLength(90);
    expect(new Set(builds.map((b) => b.sku)).size).toBe(90);
    expect(builds.filter((b) => b.isDefault).map((b) => b.sku)).toEqual([
      'AMT-MS-CS-BKS-BAR',
    ]);
  });

  it('seeds Amatus with 90 builds and its derived data', async () => {
    const res = await seedAmatus(run);
    expect(res.variantsCreated).toBe(90);

    const p = await one(
      'SELECT from_price, variant_count FROM products WHERE id = $1',
      [res.productId],
    );
    expect(p).toEqual({ from_price: '1800.00', variant_count: 90 });
    expect(await one('SELECT count(*)::int AS n FROM variant_parts')).toEqual({
      n: 360,
    });
    expect(await one('SELECT count(*)::int AS n FROM part_values')).toEqual({
      n: 23,
    });

    const facets = await one(
      'SELECT count(*)::int AS sets, sum(build_count)::int AS builds FROM product_facet_sets',
    );
    expect(facets.builds).toBe(90);
    // 5 dial colours x (steel case: steel + leather straps; gold case: leather) = 15 distinct mixes
    expect(facets.sets).toBe(15);
  });

  it('answers a two-filter query from the facet sets (OR within, AND across, one real build)', async () => {
    const q = `SELECT coalesce(sum(build_count), 0)::int AS n FROM product_facet_sets
                WHERE facets @> $1::jsonb AND facets @> $2::jsonb`;
    expect(
      await one(q, ['{"dial.colour":"blue"}', '{"case.metal":"yg-pvd"}']),
    ).toEqual({ n: 4 });
    expect(
      await one(q, ['{"dial.colour":"blue"}', '{"strap.material":"steel"}']),
    ).toEqual({ n: 6 });
  });

  it('is idempotent', async () => {
    const res = await seedAmatus(run);
    expect(res.variantsCreated).toBe(0);
    expect(await one('SELECT count(*)::int AS n FROM variants')).toEqual({
      n: 90,
    });
  });

  it('refreshDerived follows status and price changes', async () => {
    const { id } = await one('SELECT id FROM products');
    await run(
      `UPDATE variants SET status = 'inactive' WHERE sku LIKE 'AMT-MG-%'`,
    );
    await run(
      `UPDATE variants SET price = 1750 WHERE sku = 'AMT-MS-FS-BLS-BAR'`,
    );
    await refreshDerived(run, id);
    expect(await one('SELECT from_price, variant_count FROM products')).toEqual(
      { from_price: '1750.00', variant_count: 70 },
    );
    expect(
      await one(
        `SELECT count(*)::int AS n FROM product_facet_sets WHERE facets @> '{"case.metal":"yg-pvd"}'`,
      ),
    ).toEqual({ n: 0 });
  });

  it('rejects a build that mixes a dial value into the bezel slot', async () => {
    const v = await one(
      `SELECT id, product_id FROM variants WHERE sku = 'AMT-MS-CS-BKS-BAR'`,
    );
    const dial = await one(
      `SELECT pv.id FROM part_values pv JOIN part_types t ON t.id = pv.part_type_id WHERE t.code = 'dial' LIMIT 1`,
    );
    const bezelType = await one(
      `SELECT id FROM part_types WHERE code = 'bezel'`,
    );
    await expect(
      run('INSERT INTO variant_parts VALUES ($1, $2, $3, $4)', [
        v.id,
        v.product_id,
        bezelType.id,
        dial.id,
      ]),
    ).rejects.toThrow();
  });

  it('down() removes every table and type', async () => {
    await migration.down(queryRunner);
    const left = await one(
      `SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'`,
    );
    const types = await one(
      `SELECT count(*)::int AS n FROM pg_type WHERE typname IN ('product_status', 'variant_status')`,
    );
    expect([left.n, types.n]).toEqual([0, 0]);
  });
});
