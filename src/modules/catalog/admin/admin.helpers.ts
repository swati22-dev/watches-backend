import { HttpStatus, Injectable, type PipeTransform } from '@nestjs/common';
import {
  AppException,
  ConflictException,
  NotFoundException,
  ValidationException,
} from '../../../common/errors/app.exception.js';
import { ErrorCode } from '../../../common/errors/error-codes.js';
import type { SqlRunner } from '../../../database/sql-db.js';

/** snake_case row → camelCase API object; Dates become ISO strings (millisecond precision, as `updatedAt` is echoed). */
export function toApi<T = Record<string, unknown>>(
  row: Record<string, unknown>,
): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row))
    out[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] =
      v instanceof Date ? v.toISOString() : v;
  return out as T;
}

/** Drops keys whose value is undefined (not sent); null stays (clears the column). */
export function defined(
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  );
}

/**
 * UPDATE with optimistic locking (api-design.md §1): only when `updated_at` still equals what the client read.
 * `values` maps column → value; columns in `json` are sent as jsonb. Throws 404 if the row is gone, 409 if changed.
 */
export async function updateRow(
  run: SqlRunner,
  table: string,
  where: { id: number; extra?: string; extraParams?: unknown[] },
  values: Record<string, unknown>,
  updatedAt: string,
  json: readonly string[] = [],
): Promise<Record<string, unknown>> {
  const params: unknown[] = [where.id, updatedAt, ...(where.extraParams ?? [])];
  const sets = Object.entries(values).map(([col, v]) => {
    params.push(json.includes(col) && v !== null ? JSON.stringify(v) : v);
    return `${col} = $${params.length}${json.includes(col) ? '::jsonb' : ''}`;
  });
  sets.push('updated_at = now()');
  const extra = where.extra ? ` AND ${where.extra}` : '';
  const { rows } = await run(
    `UPDATE ${table} SET ${sets.join(', ')} WHERE id = $1${extra} AND date_trunc('milliseconds', updated_at) = $2::timestamptz RETURNING *`,
    params,
  );
  if (rows.length) return rows[0];
  const exists = await run(`SELECT 1 FROM ${table} WHERE id = $1${extra}`, [
    where.id,
    ...(where.extraParams ?? []),
  ]);
  if (!exists.rows.length) throw new NotFoundException(label(table), where.id);
  throw new ConflictException(
    'The record was changed by someone else. Reload and try again',
    ErrorCode.CONCURRENT_UPDATE,
  );
}

/** Locks a row for the rest of the transaction; 404 when it does not exist. */
export async function lockRow(
  run: SqlRunner,
  table: string,
  id: number,
  extra = '',
  extraParams: unknown[] = [],
): Promise<Record<string, unknown>> {
  const { rows } = await run(
    `SELECT * FROM ${table} WHERE id = $1${extra ? ` AND ${extra}` : ''} FOR UPDATE`,
    [id, ...extraParams],
  );
  if (!rows.length) throw new NotFoundException(label(table), id);
  return rows[0];
}

/** 409 REFERENCE_IN_USE with the first 20 users and the total (api-design.md §3). */
export function inUse(
  message: string,
  usedBy: string[],
  total: number,
): ConflictException {
  return new ConflictException(message, ErrorCode.REFERENCE_IN_USE, [
    { message: `Used by ${total}`, usedBy: usedBy.slice(0, 20), total },
  ]);
}

export function unprocessable(
  code: string,
  message: string,
  details?: { message: string; [k: string]: unknown }[],
): AppException {
  return new AppException(
    code,
    message,
    HttpStatus.UNPROCESSABLE_ENTITY,
    details,
  );
}

function label(table: string): string {
  return (
    (
      {
        part_types: 'Part type',
        parts: 'Part',
        part_values: 'Option',
        products: 'Product',
        variants: 'Build',
      } as Record<string, string>
    )[table] ?? table
  );
}

/** Route ids: positive 32-bit integers (anything else is 400, never a database error). */
@Injectable()
export class IdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const n = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
    if (!(n >= 1 && n <= 2147483647))
      throw new ValidationException([
        { field: 'id', message: 'id must be a positive whole number' },
      ]);
    return n;
  }
}
