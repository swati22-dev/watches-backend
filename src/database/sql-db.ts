import { DataSource } from 'typeorm';

/** Runs one SQL statement inside the current transaction (or on a plain pg Client / PGlite). */
export type SqlRunner = (
  sql: string,
  params?: unknown[],
) => Promise<{ rows: any[]; rowCount?: number | null }>;

/**
 * Plain-SQL access for services: one-off queries and transactions. Injected as `SqlDb`; production uses TypeORM's
 * pool (TypeOrmSqlDb), unit tests use PGlite (testing/pglite-db.ts), so services run their real SQL in tests.
 */
export abstract class SqlDb {
  abstract query<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Commits when `fn` resolves, rolls back when it throws (also for errors raised at COMMIT by deferred keys). */
  abstract transaction<T>(fn: (run: SqlRunner) => Promise<T>): Promise<T>;
}

export class TypeOrmSqlDb extends SqlDb {
  constructor(private readonly ds: DataSource) {
    super();
  }

  query<T = any>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.ds.query(sql, params);
  }

  async transaction<T>(fn: (run: SqlRunner) => Promise<T>): Promise<T> {
    const qr = this.ds.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const run: SqlRunner = async (sql, params) => {
        const r = await qr.query(sql, params, true);
        return { rows: r.records as any[], rowCount: r.affected };
      };
      const result = await fn(run);
      await qr.commitTransaction();
      return result;
    } catch (err) {
      if (qr.isTransactionActive)
        await qr.rollbackTransaction().catch(() => undefined);
      throw err;
    } finally {
      await qr.release();
    }
  }
}
