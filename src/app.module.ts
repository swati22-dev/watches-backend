import { Module } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CONSTRAINT_MESSAGES } from './common/errors/constraint-messages.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor.js';
import { LoggingModule } from './common/logging/logging.module.js';
import { appConfig, dbConfig } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CATALOG_CONSTRAINT_MESSAGES } from './modules/catalog/catalog.constants.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    // infrastructure
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [appConfig, dbConfig],
      validate: validateEnv,
    }),
    LoggingModule,
    DatabaseModule,
    ThrottlerModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (app: ConfigType<typeof appConfig>) => [
        { ttl: app.throttle.ttl, limit: app.throttle.limit },
      ],
    }),
    // features
    HealthModule,
    CatalogModule,
  ],
  providers: [
    // readable messages for violated database constraints
    { provide: CONSTRAINT_MESSAGES, useValue: CATALOG_CONSTRAINT_MESSAGES },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule {}
