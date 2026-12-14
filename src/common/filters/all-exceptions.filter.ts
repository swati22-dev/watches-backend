import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Optional,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { AppException, type ErrorDetail } from '../errors/app.exception.js';
import {
  CONSTRAINT_MESSAGES,
  type ConstraintMessages,
} from '../errors/constraint-messages.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { ApiError } from '../http/api-response.js';

interface Mapped {
  status: number;
  code: string;
  message: string;
  details?: ErrorDetail[];
}

const HTTP_CODES: Record<number, string> = {
  400: ErrorCode.BAD_REQUEST,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.PAYLOAD_TOO_LARGE,
  422: ErrorCode.BUSINESS_RULE_VIOLATION,
  429: ErrorCode.TOO_MANY_REQUESTS,
  503: ErrorCode.SERVICE_UNAVAILABLE,
};

/**
 * Postgres SQLSTATE → API error. The constraint name becomes the `constraint` detail. When the constraint has a readable
 * message in `messages` (see constraint-messages.ts) it replaces the generic message; the code stays the same.
 */
function mapQueryFailed(
  err: QueryFailedError,
  messages: ConstraintMessages,
): Mapped | undefined {
  const pg = err.driverError as
    { code?: string; constraint?: string; detail?: string } | undefined;
  const known = pg?.constraint ? messages[pg.constraint] : undefined;
  const details = pg?.constraint
    ? [
        {
          message: known ?? pg.detail ?? pg.constraint,
          constraint: pg.constraint,
          ...(known && pg.detail ? { detail: pg.detail } : {}),
        },
      ]
    : undefined;
  const say = (generic: string) => known ?? generic;
  switch (pg?.code) {
    case '23505':
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.DUPLICATE_VALUE,
        message: say('A record with the same value already exists'),
        details,
      };
    case '23503':
      // Insert/update pointing at a missing row, or delete of a row still in use.
      return /still referenced/i.test(pg.detail ?? '')
        ? {
            status: HttpStatus.CONFLICT,
            code: ErrorCode.REFERENCE_IN_USE,
            message: say('This record is in use and cannot be deleted'),
            details,
          }
        : {
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: ErrorCode.REFERENCE_NOT_FOUND,
            message: say('A referenced record does not exist'),
            details,
          };
    case '23514':
    case '23502':
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: ErrorCode.CONSTRAINT_VIOLATION,
        message: say('The data breaks a database rule'),
        details,
      };
    case '40001':
    case '40P01':
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONCURRENT_UPDATE,
        message: 'The record was changed by someone else. Reload and try again',
      };
    default:
      return undefined;
  }
}

export function mapException(
  exception: unknown,
  messages: ConstraintMessages = {},
): Mapped {
  if (exception instanceof AppException) {
    return {
      status: exception.status,
      code: exception.code,
      message: exception.message,
      details: exception.details,
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    const message =
      typeof res === 'string'
        ? res
        : Array.isArray((res as { message?: unknown }).message)
          ? (res as { message: string[] }).message.join('; ')
          : ((res as { message?: string }).message ?? exception.message);
    return {
      status,
      code:
        HTTP_CODES[status] ??
        (status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST),
      message,
    };
  }
  if (exception instanceof EntityNotFoundError) {
    return {
      status: HttpStatus.NOT_FOUND,
      code: ErrorCode.NOT_FOUND,
      message: 'The record was not found',
    };
  }
  if (exception instanceof QueryFailedError) {
    const mapped = mapQueryFailed(exception, messages);
    if (mapped) return mapped;
  }
  if (
    (exception as { name?: string })?.name ===
    'OptimisticLockVersionMismatchError'
  ) {
    return {
      status: HttpStatus.CONFLICT,
      code: ErrorCode.CONCURRENT_UPDATE,
      message: 'The record was changed by someone else. Reload and try again',
    };
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: ErrorCode.INTERNAL_ERROR,
    message: 'Something went wrong on our side',
  };
}

/** Turns every thrown error into the ApiError envelope and logs server errors once. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  constructor(
    @Optional()
    @Inject(CONSTRAINT_MESSAGES)
    private readonly messages: ConstraintMessages = {},
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const mapped = mapException(exception, this.messages);
    const path = req.originalUrl ?? req.url;

    if (mapped.status >= 500) {
      this.logger.error(
        { err: exception, path, correlationId: req.id },
        mapped.message,
      );
    } else {
      this.logger.warn(
        { code: mapped.code, path, correlationId: req.id },
        mapped.message,
      );
    }

    const body: ApiError = {
      success: false,
      error: {
        code: mapped.code,
        message: mapped.message,
        ...(mapped.details ? { details: mapped.details } : {}),
      },
      correlationId: req.id as string | undefined,
      timestamp: new Date().toISOString(),
      path,
    };
    if (!res.headersSent) res.status(mapped.status).json(body);
  }
}
