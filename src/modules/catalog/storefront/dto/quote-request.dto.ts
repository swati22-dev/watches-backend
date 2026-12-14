import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class EngravingRequestDto {
  /** location code, e.g. dial, back, side */
  @IsString()
  @MaxLength(32)
  location!: string;

  /** font code; the location's default when left out */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  font?: string;

  /** trimmed; empty means no engraving here. Per-location limits are checked by the quote (ENGRAVING_INVALID). */
  @IsString()
  @MaxLength(200)
  text!: string;
}

export class QuoteRequestDto {
  @IsString()
  @Matches(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, {
    message: 'sku must be an upper-case SKU such as AMT-MS-CS-BKS-BAR',
  })
  @MaxLength(64)
  sku!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => EngravingRequestDto)
  engravings?: EngravingRequestDto[];
}
