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
  app.use(helmet());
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
  app.enableShutdownHooks();
}
