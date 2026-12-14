import { PGlite } from '@electric-sql/pglite';
import { DataSource, type QueryRunner } from 'typeorm';
import { CreateCatalog1797230400000 } from '../../../database/migrations/1797230400000-CreateCatalog.js';
import { SnakeNamingStrategy } from '../../../database/snake-naming.strategy.js';
import { CATALOG_ENTITIES } from './index.js';

/** Guards against drift: every column an entity maps must exist in the table the migration creates. */
describe('catalog entities match the migration', () => {
  let db: PGlite;
  let ds: DataSource;

  beforeAll(async () => {
    db = new PGlite();
    await new CreateCatalog1797230400000().up({
      query: (sql: string) => db.query(sql),
    } as unknown as QueryRunner);
    ds = new DataSource({
      type: 'postgres',
      entities: CATALOG_ENTITIES,
      namingStrategy: new SnakeNamingStrategy(),
    });
    // builds entity metadata without connecting (protected in the typings; used here on purpose)
    await (
      ds as unknown as { buildMetadatas(): Promise<void> }
    ).buildMetadatas();
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it('maps all 8 tables', () => {
    expect(ds.entityMetadatas.map((m) => m.tableName).sort()).toEqual([
      'part_types',
      'part_values',
      'parts',
      'product_facet_sets',
      'product_steps',
      'products',
      'variant_parts',
      'variants',
    ]);
  });

  it('maps every table column, with no column the table lacks', async () => {
    const { rows } = await db.query<{
      table_name: string;
      column_name: string;
    }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    for (const m of ds.entityMetadatas) {
      const inDb = rows
        .filter((r) => r.table_name === m.tableName)
        .map((r) => r.column_name)
        .sort();
      const mapped = [...new Set(m.columns.map((c) => c.databaseName))].sort();
      expect({ table: m.tableName, columns: mapped }).toEqual({
        table: m.tableName,
        columns: inDb,
      });
    }
  });

  it('uses the primary keys the migration declares', async () => {
    const { rows } = await db.query<{ table_name: string; cols: string }>(
      `SELECT tc.table_name, string_agg(kcu.column_name, ',' ORDER BY kcu.column_name) AS cols
         FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public'
        GROUP BY tc.table_name`,
    );
    for (const m of ds.entityMetadatas) {
      const pk = m.primaryColumns
        .map((c) => c.databaseName)
        .sort()
        .join(',');
      expect({ table: m.tableName, pk }).toEqual({
        table: m.tableName,
        pk: rows.find((r) => r.table_name === m.tableName)?.cols,
      });
    }
  });
});
