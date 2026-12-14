// Loads the Amatus sample catalogue (90 builds) into the database from .env. Safe to run again.
// Needs the build output and the migrations applied: npm run migration:run && npm run seed:amatus
import { existsSync } from 'node:fs';
import pg from 'pg';
import { seedAmatus } from '../dist/database/seeds/amatus.seed.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const { DB_HOST = 'localhost', DB_PORT = '5432', DB_USER = 'postgres', DB_PASSWORD = '', DB_NAME = 'watches', DB_SSL } = process.env;

const db = new pg.Client({ host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, database: DB_NAME, ssl: DB_SSL === 'true' && { rejectUnauthorized: false } });
await db.connect();
try {
  const { productId, variantsCreated } = await seedAmatus((sql, params) => db.query(sql, params));
  console.log(`amatus: product ${productId}, ${variantsCreated} new builds`);
} finally {
  await db.end();
}
