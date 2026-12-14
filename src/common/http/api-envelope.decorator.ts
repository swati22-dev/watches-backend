import { applyDecorators, HttpStatus, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiResponse,
  type ApiResponseSchemaHost,
  getSchemaPath,
} from '@nestjs/swagger';

type SchemaObject = ApiResponseSchemaHost['schema'];

/**
 * Documents the success envelope in Swagger.
 *   @ApiEnvelope(ProductDetailDto)                    → data: ProductDetailDto
 *   @ApiEnvelope(FeaturedVariantDto, { isArray: true }) → data: FeaturedVariantDto[]
 *   @ApiEnvelope(ProductCardDto, { paginated: true })    → data: ProductCardDto[], meta: PageMeta
 */
export function ApiEnvelope<T extends Type<unknown>>(
  model: T,
  opts: {
    status?: HttpStatus;
    isArray?: boolean;
    paginated?: boolean;
    description?: string;
  } = {},
) {
  const many = opts.isArray || opts.paginated;
  const data: SchemaObject = many
    ? { type: 'array', items: { $ref: getSchemaPath(model) } }
    : ({ $ref: getSchemaPath(model) } as SchemaObject);
  const meta: Record<string, SchemaObject> = opts.paginated
    ? {
        meta: {
          type: 'object',
          properties: {
            page: { type: 'integer' },
            pageSize: { type: 'integer' },
            total: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
      }
    : {};
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status: opts.status ?? HttpStatus.OK,
      description: opts.description,
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data,
          ...meta,
          correlationId: { type: 'string' },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    }),
  );
}
