// Creates the database named in .env (DB_NAME) if it does not exist. Run before migrations (npm run migration:run does).
import { existsSync } from 'node:fs';
import pg from 'pg';

if (existsSync('.env')) process.loadEnvFile('.env');
const { DB_HOST = 'localhost', DB_PORT = '5432', DB_USER = 'postgres', DB_PASSWORD = '', DB_NAME = 'watches', DB_SSL } = process.env;

const admin = new pg.Client({ host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, database: 'postgres', ssl: DB_SSL === 'true' && { rejectUnauthorized: false } });
await admin.connect();
const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME]);
if (!rowCount) {
  await admin.query(`CREATE DATABASE "${DB_NAME.replace(/"/g, '""')}"`);
  console.log(`created database ${DB_NAME}`);
} else console.log(`database ${DB_NAME} already exists`);
await admin.end();
