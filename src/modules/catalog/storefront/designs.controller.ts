import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiEnvelope } from '../../../common/http/api-envelope.decorator.js';
import { CreateDesignDto, DesignDto } from './dto/design.dto.js';
import { DesignsService } from './designs.service.js';
import { StorefrontCacheInterceptor } from './storefront-cache.interceptor.js';

/** Saved designs (share links), S8–S9 (api-design.md §2, ADR-019). Public; the only storefront write. */
@ApiTags('storefront')
@UseInterceptors(StorefrontCacheInterceptor)
@Controller()
export class DesignsController {
  constructor(private readonly service: DesignsService) {}

  @Post('products/:slug/designs')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'S8 · Save a build and its engravings as a design; returns its share code',
  })
  @ApiEnvelope(DesignDto)
  create(
    @Param('slug') slug: string,
    @Body() body: CreateDesignDto,
  ): Promise<DesignDto> {
    return this.service.create(slug, body);
  }

  @Get('designs/:code')
  @ApiOperation({ summary: 'S9 · A saved design by its share code' })
  @ApiEnvelope(DesignDto)
  get(@Param('code') code: string): Promise<DesignDto> {
    return this.service.get(code);
  }
}
