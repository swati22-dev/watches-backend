/**
 * DataSource for the TypeORM CLI only (migrations). The Nest app does not import this file.
 * The CLI runs against the compiled output, so build first (the npm scripts do):
 *   npm run migration:run
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { dbConfig } from '../config/configuration.js';
import { buildDataSourceOptions } from './database.options.js';

if (existsSync('.env')) process.loadEnvFile('.env');

export default new DataSource({
  ...buildDataSourceOptions(dbConfig()),
  entities: ['dist/modules/**/*.entity.js'],
  migrations: ['dist/database/migrations/*.js'],
});
