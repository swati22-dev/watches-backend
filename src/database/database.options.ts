import type { DataSourceOptions } from 'typeorm';
import type { DbConfig } from '../config/configuration.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

/**
 * Shared by the Nest app (TypeOrmModule) and the migration CLI (data-source.ts),
 * so both always connect the same way.
 *
 * synchronize is ALWAYS false: every schema change goes through a migration.
 */
export function buildDataSourceOptions(db: DbConfig): DataSourceOptions {
  return {
    type: 'postgres',
    host: db.host,
    port: db.port,
    username: db.username,
    password: db.password,
    database: db.database,
    ssl: db.ssl ? { rejectUnauthorized: false } : false,
    logging: db.logging,
    synchronize: false,
    migrationsRun: false,
    namingStrategy: new SnakeNamingStrategy(),
    migrationsTableName: 'typeorm_migrations',
    extra: { max: db.poolMax },
  };
}
