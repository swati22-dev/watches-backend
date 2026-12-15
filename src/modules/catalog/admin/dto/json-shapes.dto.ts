import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AMOUNT, AMOUNT_MESSAGE, CODE, CODE_MESSAGE } from './common.dto.js';

/** jsonb shapes (catalog.types.ts); validated on every write (api-design.md §3). */
export class SeoDto {
  @IsOptional() @IsString() @MaxLength(200) metaTitle?: string;
  @IsOptional() @IsString() @MaxLength(500) metaDescription?: string;
  @IsOptional() @IsString() @MaxLength(500) canonicalUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) ogImage?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  keywords?: string[];
}

export class SpecsDto {
  @IsOptional() @IsString() @MaxLength(200) movement?: string | null;
  @IsOptional() @IsNumber() @Min(1) @Max(100) diameterMm?: number | null;
  @IsOptional() @IsString() @MaxLength(100) waterResistance?: string | null;
}

export class DetailsDto {
  @IsOptional() @IsString() @MaxLength(1000) shortDescription?: string | null;
  @IsOptional() @IsString() @MaxLength(20000) description?: string | null;
  @IsOptional() @ValidateNested() @Type(() => SpecsDto) specs?: SpecsDto;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(/^[A-Z]{2}$/, {
    each: true,
    message: 'markets are ISO country codes such as GB',
  })
  markets?: string[];
  @IsOptional() @IsString() @MaxLength(5000) warranty?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) delivery?: string | null;
}

export class MediaDto {
  @IsOptional() @IsString() @MaxLength(500) plpCard?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  gallery?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  lifestyle?: string[];
  /** e.g. /renders/amatus/{sku}/{view}.webp */
  @IsOptional() @IsString() @MaxLength(500) renderPattern?: string;
}

export class PlpDto {
  @IsOptional() @IsString() @MaxLength(40) badge?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  cardSpecs?: string[];
  @IsOptional() @IsBoolean() showFromPrice?: boolean;
}

export class EngravingFontDto {
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(32)
  code!: string;
  @IsString() @MaxLength(60) label!: string;
}

export class EngravingLocationDto {
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(32)
  code!: string;
  @IsString() @MaxLength(60) label!: string;
  @IsInt() @Min(1) @Max(50) maxChars!: number;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) fonts!: string[];
  @IsString() defaultFont!: string;
  /** regular expression the text must match; default letters, digits, space and . , & ' - */
  @IsOptional() @IsString() @MaxLength(200) charset?: string;
}

export class EngravingDto {
  @Matches(AMOUNT, { message: `surcharge ${AMOUNT_MESSAGE}` })
  surcharge!: string;
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => EngravingFontDto)
  fonts!: EngravingFontDto[];
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => EngravingLocationDto)
  locations!: EngravingLocationDto[];
}

export class VariantMediaDto {
  @IsOptional() @IsString() @MaxLength(500) front?: string;
  @IsOptional() @IsString() @MaxLength(500) side?: string;
  @IsOptional() @IsString() @MaxLength(500) back?: string;
  @IsOptional() @IsString() @MaxLength(500) thumbnail?: string | null;
}

export class SourceDto {
  @IsString() @MaxLength(100) sheet!: string;
  @IsOptional() @IsString() @MaxLength(20) column!: string | null;
}
