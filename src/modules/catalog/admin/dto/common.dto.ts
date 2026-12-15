import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';

export const CODE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const CODE_MESSAGE =
  'must be lower-case letters and digits separated by single hyphens, e.g. apex-dial';
export const SKU = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
export const AMOUNT = /^\d{1,8}(\.\d{1,2})?$/;
export const AMOUNT_MESSAGE = 'must be an amount such as 1800 or 1800.00';

/** PATCH / PUT bodies carry the `updatedAt` the client last read; a mismatch is 409 CONCURRENT_UPDATE. */
export class UpdatedAtDto {
  @IsDateString()
  updatedAt!: string;
}

/** Admin lists: `page` from 1, `pageSize` 1–100 (default 50). */
export class AdminPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 50;

  /** text search on code / name (or SKU) */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Query-string boolean: "true" / "false" only. */
export const ToBool = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

export class ActiveFilterDto extends AdminPageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ToBool()
  @IsBoolean()
  isActive?: boolean;
}

/** A flat object of string values with code-like keys: value attributes { colour: "blue" } or a selection { "dial": "apex-dial.blue-steel" }. */
export function IsStringRecord(opts?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isStringRecord',
      target: target.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be an object of text values with lower-case keys (at most 30)`,
        ...opts,
      },
      validator: {
        validate: (v: unknown) =>
          v !== null &&
          typeof v === 'object' &&
          !Array.isArray(v) &&
          Object.keys(v).length <= 30 &&
          Object.entries(v).every(
            ([k, x]) =>
              /^[a-z][a-z0-9_-]{0,63}$/.test(k) &&
              typeof x === 'string' &&
              x.length <= 200,
          ),
      },
    });
}
