import { PGlite } from '@electric-sql/pglite';
import type { QueryRunner } from 'typeorm';
import { CreateCatalog1797230400000 } from '../migrations/1797230400000-CreateCatalog.js';
import { CreateDesigns1797316800000 } from '../migrations/1797316800000-CreateDesigns.js';
import { seedAmatus } from '../seeds/amatus.seed.js';
import { SqlDb, type SqlRunner } from '../sql-db.js';

/** SqlDb over PGlite, for unit tests. Not part of the build (tsconfig.build.json excludes testing/). */
export class PgliteSqlDb extends SqlDb {
  constructor(readonly pg: PGlite) {
    super();
  }

  async query<T = any>(sql: string, params?: unknown[]): Promise<T[]> {
    return (await this.pg.query<T>(sql, params)).rows;
  }

  transaction<T>(fn: (run: SqlRunner) => Promise<T>): Promise<T> {
    return this.pg.transaction((tx) =>
      fn(async (sql, params) => {
        const r = await tx.query<any>(sql, params);
        return { rows: r.rows, rowCount: r.affectedRows };
      }),
    );
  }
}

/** A fresh in-memory database with every migration applied and, optionally, the Amatus sample. */
export async function createTestDb(
  opts: { seed?: boolean } = {},
): Promise<PgliteSqlDb> {
  const pg = new PGlite();
  const runner = {
    query: (sql: string) => pg.query(sql),
  } as unknown as QueryRunner;
  await new CreateCatalog1797230400000().up(runner);
  await new CreateDesigns1797316800000().up(runner);
  if (opts.seed) await seedAmatus((sql, params) => pg.query(sql, params));
  return new PgliteSqlDb(pg);
}
