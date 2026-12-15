import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AdminPageQueryDto,
  AMOUNT,
  AMOUNT_MESSAGE,
  IsStringRecord,
  SKU,
  ToBool,
} from './common.dto.js';
import { SourceDto, VariantMediaDto } from './json-shapes.dto.js';

export class VariantListQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @ToBool()
  @IsBoolean()
  featured?: boolean;
}

export class CreateVariantDto {
  @Matches(SKU, {
    message:
      'sku must be upper-case letters and digits separated by hyphens, e.g. AMT-MS-CS-BKS-BAR',
  })
  @MaxLength(64)
  sku!: string;
  /** one option key per step of the product: { "dial": "apex-dial.blue-steel", "case": "modus-case.matte-steel", … } */
  @IsStringRecord() selection!: Record<string, string>;
  /** null = the product's base price */
  @IsOptional()
  @Matches(AMOUNT, { message: `price ${AMOUNT_MESSAGE}` })
  price?: string | null;
  @IsOptional() @IsIn(['active', 'inactive']) status?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  /** required when featured */
  @IsOptional() @IsInt() @Min(0) plpRank?: number | null;
  @IsOptional() @IsString() @MaxLength(100) cardTitle?: string | null;
  @IsOptional()
  @ValidateNested()
  @Type(() => VariantMediaDto)
  media?: VariantMediaDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => SourceDto)
  source?: SourceDto | null;
}

/** sku never changes */
export class UpdateVariantDto extends PartialType(
  OmitType(CreateVariantDto, ['sku'] as const),
) {
  @IsDateString() updatedAt!: string;
}

export class BulkVariantsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateVariantDto)
  variants!: CreateVariantDto[];
}
