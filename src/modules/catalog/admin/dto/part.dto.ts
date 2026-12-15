import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ActiveFilterDto,
  CODE,
  CODE_MESSAGE,
  IsStringRecord,
} from './common.dto.js';

// ---- part types
export class CreatePartTypeDto {
  /** e.g. dial; never changes */
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(64)
  code!: string;
  @IsString() @MaxLength(100) name!: string;
  @IsOptional() @IsInt() @Min(0) @Max(32767) sortOrder?: number;
}

export class UpdatePartTypeDto extends PartialType(
  OmitType(CreatePartTypeDto, ['code'] as const),
) {
  @IsDateString() updatedAt!: string;
}

// ---- parts
export class PartListQueryDto extends ActiveFilterDto {
  /** part type code, e.g. dial */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  partType?: string;
}

export class CreatePartDto {
  @Type(() => Number) @IsInt() @Min(1) partTypeId!: number;
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(64)
  code!: string;
  @IsString() @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(32767) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

/** code and part type never change (api-design.md §3) */
export class UpdatePartDto extends PartialType(
  OmitType(CreatePartDto, ['code', 'partTypeId'] as const),
) {
  @IsDateString() updatedAt!: string;
}

// ---- part values (options)
export class CreatePartValueDto {
  @Matches(CODE, { message: `code ${CODE_MESSAGE}` })
  @MaxLength(64)
  code!: string;
  @IsString() @MaxLength(200) label!: string;
  @IsString() @MaxLength(200) displayName!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  /** filterable facts, e.g. { "colour": "blue", "indexes": "steel" } */
  @IsOptional() @IsStringRecord() attributes?: Record<string, string>;
  @IsOptional() @IsString() @MaxLength(500) swatchUrl?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(32767) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdatePartValueDto extends PartialType(
  OmitType(CreatePartValueDto, ['code'] as const),
) {
  @IsDateString() updatedAt!: string;
}
