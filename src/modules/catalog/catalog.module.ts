import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { SqlDb, TypeOrmSqlDb } from '../../database/sql-db.js';
import {
  PartsAdminController,
  ProductsAdminController,
} from './admin/catalog-admin.controller.js';
import { PartTypesAdminService } from './admin/part-types.admin.service.js';
import { PartsAdminService } from './admin/parts.admin.service.js';
import { ProductsAdminService } from './admin/products.admin.service.js';
import { VariantsAdminService } from './admin/variants.admin.service.js';
import { CATALOG_ENTITIES } from './persistence/index.js';
import { DesignsController } from './storefront/designs.controller.js';
import { DesignsService } from './storefront/designs.service.js';
import { StorefrontController } from './storefront/storefront.controller.js';
import { StorefrontRepository } from './storefront/storefront.repository.js';
import { StorefrontService } from './storefront/storefront.service.js';

/**
 * Catalogue context: parts, products, builds. ./storefront = public reads (S1–S7) and saved designs (S8–S9); ./admin = catalogue management
 * (api-design.md §3, ADR-018), used by the admin screen served at /admin.
 */
@Module({
  imports: [TypeOrmModule.forFeature(CATALOG_ENTITIES)],
  controllers: [
    StorefrontController,
    DesignsController,
    PartsAdminController,
    ProductsAdminController,
  ],
  providers: [
    {
      provide: SqlDb,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new TypeOrmSqlDb(ds),
    },
    StorefrontRepository,
    StorefrontService,
    DesignsService,
    PartTypesAdminService,
    PartsAdminService,
    ProductsAdminService,
    VariantsAdminService,
  ],
  exports: [TypeOrmModule],
})
export class CatalogModule {}
