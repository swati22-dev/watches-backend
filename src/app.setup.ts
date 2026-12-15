import { fileURLToPath } from 'node:url';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { validationExceptionFactory } from './common/errors/validation.factory.js';
import { CORRELATION_ID_HEADER } from './common/logging/logging.module.js';
import type { AppConfig } from './config/configuration.js';

/** HTTP setup shared by main.ts and the e2e tests, so tests run the real pipeline. */
export function configureApp(
  app: NestExpressApplication,
  cfg: AppConfig,
): void {
  // no TLS in front of the app yet, so plain-http asset requests are not upgraded (would break /admin on a LAN address)
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  app.use(compression());
  app.set('etag', 'weak'); // storefront GETs answer If-None-Match with 304 (api-design.md §1)
  app.useBodyParser('json', { limit: cfg.bodyLimit });
  app.enableCors({
    origin: cfg.corsOrigins.includes('*') ? true : cfg.corsOrigins,
    exposedHeaders: [CORRELATION_ID_HEADER, 'ETag'],
  });

  // /api/v1/...  (health is version-neutral: /api/health/...)
  app.setGlobalPrefix(cfg.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  // admin screen: static pages in <repo>/admin (same folder from src/ and from dist/), calling /api/v1/admin
  app.useStaticAssets(ADMIN_DIR, { prefix: '/admin', index: 'index.html' });
  app.enableShutdownHooks();
}

export const ADMIN_DIR = fileURLToPath(new URL('../admin', import.meta.url));
