import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CATALOG_ENTITIES } from './persistence/index.js';
import { StorefrontController } from './storefront/storefront.controller.js';
import { StorefrontRepository } from './storefront/storefront.repository.js';
import { StorefrontService } from './storefront/storefront.service.js';

/**
 * Catalogue context: parts, products, builds. The storefront read API (S1–S7) lives in ./storefront; the admin API
 * (deferred, ADR-015) will live in ./admin.
 */
@Module({
  imports: [TypeOrmModule.forFeature(CATALOG_ENTITIES)],
  controllers: [StorefrontController],
  providers: [StorefrontRepository, StorefrontService],
  exports: [TypeOrmModule],
})
export class CatalogModule {}
