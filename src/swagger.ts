import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { AppConfig } from './config/configuration.js';

/** Swagger UI at /api/docs, OpenAPI JSON at /api/docs-json. */
export function setupSwagger(app: INestApplication, cfg: AppConfig): void {
  const config = new DocumentBuilder()
    .setTitle('Watches backend API')
    .setDescription(
      'Watch catalogue for the listing page (PLP) and the product page configurator (PDP). All responses use the envelope ' +
        '{ success, data, meta?, correlationId, timestamp } or ' +
        '{ success: false, error: { code, message, details? }, correlationId, timestamp, path }.',
    )
    .setVersion(cfg.version)
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${cfg.apiPrefix}/docs`, app, document);
}
