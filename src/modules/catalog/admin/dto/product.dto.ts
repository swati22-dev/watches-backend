import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AdminPageQueryDto,
  AMOUNT,
  AMOUNT_MESSAGE,
  CODE,
  CODE_MESSAGE,
} from './common.dto.js';
import {
  DetailsDto,
  EngravingDto,
  MediaDto,
  PlpDto,
  SeoDto,
} from './json-shapes.dto.js';

export class ProductListQueryDto extends AdminPageQueryDto {
  @ApiPropertyOptional({ enum: ['draft', 'active', 'archived'] })
  @IsOptional()
  @IsIn(['draft', 'active', 'archived'])
  status?: string;
}

export class CreateProductDto {
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(64)
  code!: string;
  @Matches(CODE, { message: `slug ${CODE_MESSAGE}` })
  @MaxLength(100)
  slug!: string;
  @IsString() @MaxLength(200) name!: string;
  @IsString() @MaxLength(200) title!: string;
  @Matches(AMOUNT, { message: `basePrice ${AMOUNT_MESSAGE}` })
  basePrice!: string;
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be an ISO code such as GBP',
  })
  currency?: string;
  @IsOptional() @IsInt() @Min(0) plpSortRank?: number;
  @IsOptional() @IsInt() @Min(1) @Max(52) leadTimeWeeks?: number;
  @IsOptional() @IsInt() @Min(1) @Max(52) engravedLeadTimeWeeks?: number;
  @IsOptional() @ValidateNested() @Type(() => SeoDto) seo?: SeoDto;
  @IsOptional() @ValidateNested() @Type(() => DetailsDto) details?: DetailsDto;
  @IsOptional() @ValidateNested() @Type(() => MediaDto) media?: MediaDto;
  @IsOptional() @ValidateNested() @Type(() => PlpDto) plp?: PlpDto;
  /** null = no engraving offered */
  @IsOptional()
  @ValidateNested()
  @Type(() => EngravingDto)
  engraving?: EngravingDto | null;
}

/** code never changes; status changes through publish / archive */
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['code'] as const),
) {
  @IsDateString() updatedAt!: string;
}

export class StepDto {
  @Type(() => Number) @IsInt() @Min(1) partTypeId!: number;
  @IsString() @MaxLength(100) label!: string;
  /** attribute the storefront groups options by, e.g. colour */
  @IsOptional() @IsString() @MaxLength(40) groupBy?: string | null;
  @IsInt() @Min(0) @Max(32767) sortOrder!: number;
}

export class PutStepsDto {
  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StepDto)
  steps!: StepDto[];
  @IsDateString() updatedAt!: string;
}
