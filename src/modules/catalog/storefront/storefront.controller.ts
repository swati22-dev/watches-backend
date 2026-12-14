import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiEnvelope } from '../../../common/http/api-envelope.decorator.js';
import type { PaginatedResult } from '../../../common/http/pagination.js';
import { FACET_FILTERS } from '../catalog.constants.js';
import { FeaturedQueryDto } from './dto/featured-query.dto.js';
import { QuoteRequestDto } from './dto/quote-request.dto.js';
import {
  ConfiguratorDto,
  FeaturedVariantDto,
  ListingFiltersDto,
  ProductCardDto,
  ProductDetailDto,
  QuoteDto,
  VariantDetailDto,
} from './dto/storefront-responses.dto.js';
import { LISTING_SORTS, parseListingQuery } from './listing-query.js';
import { StorefrontCacheInterceptor } from './storefront-cache.interceptor.js';
import { StorefrontService } from './storefront.service.js';

const ListingQueryDocs =
  () =>
  (target: object, key: string | symbol, descriptor: PropertyDescriptor) => {
    ApiQuery({
      name: 'page',
      required: false,
      type: Number,
      description: 'from 1',
    })(target, key, descriptor);
    ApiQuery({
      name: 'pageSize',
      required: false,
      type: Number,
      description: 'default 24, max 60',
    })(target, key, descriptor);
    ApiQuery({ name: 'sort', required: false, enum: LISTING_SORTS })(
      target,
      key,
      descriptor,
    );
    ApiQuery({
      name: 'minPrice',
      required: false,
      type: String,
      example: '1500',
    })(target, key, descriptor);
    ApiQuery({
      name: 'maxPrice',
      required: false,
      type: String,
      example: '2000',
    })(target, key, descriptor);
    for (const f of FACET_FILTERS)
      ApiQuery({
        name: `attr[${f.key}]`,
        required: false,
        type: String,
        description: `${f.label}: values separated by commas (OR); filters combine with AND on one build`,
      })(target, key, descriptor);
  };

/** Storefront API S1–S7 (api-design.md §2). Public, read-only except the computed quote. */
@ApiTags('storefront')
@UseInterceptors(StorefrontCacheInterceptor)
@Controller()
export class StorefrontController {
  constructor(private readonly service: StorefrontService) {}

  @Get('products')
  @ApiOperation({
    summary: 'S1 · Product cards for the PLP, with filters and sort',
  })
  @ListingQueryDocs()
  @ApiEnvelope(ProductCardDto, { paginated: true })
  listProducts(
    @Query() query: Record<string, unknown>,
  ): Promise<PaginatedResult<ProductCardDto>> {
    return this.service.listProducts(parseListingQuery(query));
  }

  @Get('products/filters')
  @ApiOperation({
    summary: 'S2 · Filter values with product counts for the PLP',
  })
  @ListingQueryDocs()
  @ApiEnvelope(ListingFiltersDto)
  listFilters(
    @Query() query: Record<string, unknown>,
  ): Promise<ListingFiltersDto> {
    return this.service.listFilters(parseListingQuery(query));
  }

  @Get('featured-variants')
  @ApiOperation({ summary: 'S3 · Featured builds shown as extra PLP cards' })
  @ApiEnvelope(FeaturedVariantDto, { isArray: true })
  listFeatured(
    @Query() query: FeaturedQueryDto,
  ): Promise<FeaturedVariantDto[]> {
    return this.service.listFeatured(query.limit);
  }

  @Get('products/:slug')
  @ApiOperation({
    summary:
      'S4 · PDP: product, steps with options, engraving rules, default build',
  })
  @ApiEnvelope(ProductDetailDto)
  getProduct(@Param('slug') slug: string): Promise<ProductDetailDto> {
    return this.service.getProduct(slug);
  }

  @Get('products/:slug/configurator')
  @ApiOperation({
    summary:
      'S5 · Options still possible per step, and the build once every step is picked',
    description:
      'One query parameter per step: ?dial=apex-dial.blue-steel&case=modus-case.matte-steel',
  })
  @ApiEnvelope(ConfiguratorDto)
  configure(
    @Param('slug') slug: string,
    @Query() picks: Record<string, unknown>,
  ): Promise<ConfiguratorDto> {
    return this.service.configure(slug, picks);
  }

  @Get('variants/:sku')
  @ApiOperation({ summary: 'S6 · One build by SKU' })
  @ApiEnvelope(VariantDetailDto)
  getVariant(@Param('sku') sku: string): Promise<VariantDetailDto> {
    return this.service.getVariant(sku);
  }

  @Post('products/:slug/quote')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'S7 · Total and lead time for a build plus engraving (computed, not stored)',
  })
  @ApiEnvelope(QuoteDto)
  quote(
    @Param('slug') slug: string,
    @Body() body: QuoteRequestDto,
  ): Promise<QuoteDto> {
    return this.service.quote(slug, body);
  }
}
