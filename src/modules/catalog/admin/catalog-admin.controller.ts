import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IdPipe } from './admin.helpers.js';
import {
  CreatePartDto,
  CreatePartTypeDto,
  CreatePartValueDto,
  PartListQueryDto,
  UpdatePartDto,
  UpdatePartTypeDto,
  UpdatePartValueDto,
} from './dto/part.dto.js';
import {
  CreateProductDto,
  ProductListQueryDto,
  PutStepsDto,
  UpdateProductDto,
} from './dto/product.dto.js';
import {
  BulkVariantsDto,
  CreateVariantDto,
  UpdateVariantDto,
  VariantListQueryDto,
} from './dto/variant.dto.js';
import { PartTypesAdminService } from './part-types.admin.service.js';
import { PartsAdminService } from './parts.admin.service.js';
import { ProductsAdminService } from './products.admin.service.js';
import { VariantsAdminService } from './variants.admin.service.js';

/**
 * Catalogue admin API (api-design.md §3), under /api/v1/admin. Open for now: roles and permissions come later (ADR-018).
 * PATCH / PUT bodies carry the `updatedAt` last read; a mismatch is 409 CONCURRENT_UPDATE.
 */
@ApiTags('admin: parts')
@Controller('admin')
export class PartsAdminController {
  constructor(
    private readonly partTypes: PartTypesAdminService,
    private readonly parts: PartsAdminService,
  ) {}

  @Get('part-types')
  @ApiOperation({ summary: 'All part types, with how many parts each has' })
  listPartTypes() {
    return this.partTypes.list();
  }

  @Post('part-types')
  createPartType(@Body() dto: CreatePartTypeDto) {
    return this.partTypes.create(dto);
  }

  @Patch('part-types/:id')
  updatePartType(
    @Param('id', IdPipe) id: number,
    @Body() dto: UpdatePartTypeDto,
  ) {
    return this.partTypes.update(id, dto);
  }

  @Delete('part-types/:id')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Delete a part type no part or product step uses (409 REFERENCE_IN_USE otherwise)',
  })
  removePartType(@Param('id', IdPipe) id: number) {
    return this.partTypes.remove(id);
  }

  @Get('parts')
  listParts(@Query() q: PartListQueryDto) {
    return this.parts.list(q);
  }

  @Get('parts/:id')
  @ApiOperation({ summary: 'A part with its options' })
  getPart(@Param('id', IdPipe) id: number) {
    return this.parts.get(id);
  }

  @Post('parts')
  createPart(@Body() dto: CreatePartDto) {
    return this.parts.create(dto);
  }

  @Patch('parts/:id')
  updatePart(@Param('id', IdPipe) id: number, @Body() dto: UpdatePartDto) {
    return this.parts.update(id, dto);
  }

  @Delete('parts/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a part and its options when no build uses them',
  })
  removePart(@Param('id', IdPipe) id: number) {
    return this.parts.remove(id);
  }

  @Post('parts/:id/values')
  @ApiOperation({ summary: 'Add an option to a part' })
  createValue(
    @Param('id', IdPipe) id: number,
    @Body() dto: CreatePartValueDto,
  ) {
    return this.parts.createValue(id, dto);
  }

  @Patch('parts/:id/values/:valueId')
  updateValue(
    @Param('id', IdPipe) id: number,
    @Param('valueId', IdPipe) valueId: number,
    @Body() dto: UpdatePartValueDto,
  ) {
    return this.parts.updateValue(id, valueId, dto);
  }

  @Delete('parts/:id/values/:valueId')
  @HttpCode(204)
  removeValue(
    @Param('id', IdPipe) id: number,
    @Param('valueId', IdPipe) valueId: number,
  ) {
    return this.parts.removeValue(id, valueId);
  }
}

@ApiTags('admin: products')
@Controller('admin')
export class ProductsAdminController {
  constructor(
    private readonly products: ProductsAdminService,
    private readonly variants: VariantsAdminService,
  ) {}

  @Get('products')
  listProducts(@Query() q: ProductListQueryDto) {
    return this.products.list(q);
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'A product with its steps' })
  getProduct(@Param('id', IdPipe) id: number) {
    return this.products.get(id);
  }

  @Post('products')
  @ApiOperation({ summary: 'Create a product (as draft)' })
  createProduct(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Patch('products/:id')
  updateProduct(
    @Param('id', IdPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(id, dto);
  }

  @Put('products/:id/steps')
  @ApiOperation({ summary: 'Replace the configurator steps' })
  putSteps(@Param('id', IdPipe) id: number, @Body() dto: PutStepsDto) {
    return this.products.putSteps(id, dto);
  }

  @Post('products/:id/publish')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Put the product on the storefront (409 PRODUCT_NOT_PUBLISHABLE lists what is missing)',
  })
  publish(@Param('id', IdPipe) id: number) {
    return this.products.publish(id);
  }

  @Post('products/:id/archive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take the product off the storefront' })
  archive(@Param('id', IdPipe) id: number) {
    return this.products.archive(id);
  }

  @Delete('products/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a draft or archived product with its steps and builds',
  })
  removeProduct(@Param('id', IdPipe) id: number) {
    return this.products.remove(id);
  }

  @Get('products/:id/variants')
  listVariants(
    @Param('id', IdPipe) id: number,
    @Query() q: VariantListQueryDto,
  ) {
    return this.variants.list(id, q);
  }

  @Post('products/:id/variants')
  @ApiOperation({ summary: 'Create a build from one option per step' })
  createVariant(
    @Param('id', IdPipe) id: number,
    @Body() dto: CreateVariantDto,
  ) {
    return this.variants.create(id, dto);
  }

  @Post('products/:id/variants/bulk')
  @ApiOperation({
    summary:
      'Create up to 500 builds, all or nothing (422 BULK_INVALID lists every failing item)',
  })
  bulkCreate(@Param('id', IdPipe) id: number, @Body() dto: BulkVariantsDto) {
    return this.variants.bulkCreate(id, dto);
  }

  @Post('products/:id/variants/recalculate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Rebuild from price, build count and listing filter data',
  })
  recalculate(@Param('id', IdPipe) id: number) {
    return this.variants.recalculate(id);
  }

  @Get('variants/:id')
  getVariant(@Param('id', IdPipe) id: number) {
    return this.variants.get(id);
  }

  @Patch('variants/:id')
  updateVariant(
    @Param('id', IdPipe) id: number,
    @Body() dto: UpdateVariantDto,
  ) {
    return this.variants.update(id, dto);
  }

  @Delete('variants/:id')
  @HttpCode(204)
  removeVariant(@Param('id', IdPipe) id: number) {
    return this.variants.remove(id);
  }
}
