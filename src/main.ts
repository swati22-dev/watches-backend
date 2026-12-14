import type { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { appConfig } from './config/configuration.js';
import { setupSwagger } from './swagger.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const cfg = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.useLogger(app.get(Logger));
  configureApp(app, cfg);
  if (cfg.swaggerEnabled) setupSwagger(app, cfg);

  await app.listen(cfg.port);
  app
    .get(Logger)
    .log(
      `watches-backend listening on http://localhost:${cfg.port}/${cfg.apiPrefix}`,
      'Bootstrap',
    );
}
await bootstrap();
