import { registerAs } from '@nestjs/config';

/**
 * Typed config namespaces. Read them with `@Inject(appConfig.KEY) cfg: ConfigType<typeof appConfig>`.
 * Values are already validated by validateEnv().
 */
export const appConfig = registerAs('app', () => ({
  env: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 3000),
  apiPrefix: process.env.API_PREFIX ?? 'api',
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  swaggerEnabled: process.env.SWAGGER_ENABLED !== 'false',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  bodyLimit: process.env.BODY_LIMIT ?? '100kb',
  throttle: {
    ttl: Number(process.env.THROTTLE_TTL_MS ?? 60000),
    limit: Number(process.env.THROTTLE_LIMIT ?? 600),
  },
  /** Cache-Control max-age for storefront GETs (api-design.md §1). */
  storefrontCacheSeconds: Number(process.env.STOREFRONT_CACHE_SECONDS ?? 60),
  version: process.env.APP_VERSION ?? '0.0.1',
}));

export const dbConfig = registerAs('db', () => ({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'postgres',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? 'watches',
  ssl: process.env.DB_SSL === 'true',
  logging: process.env.DB_LOGGING === 'true',
  poolMax: Number(process.env.DB_POOL_MAX ?? 10),
}));

export type AppConfig = ReturnType<typeof appConfig>;
export type DbConfig = ReturnType<typeof dbConfig>;
