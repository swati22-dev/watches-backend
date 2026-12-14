import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes.js';

export interface ErrorDetail {
  field?: string;
  message: string;
  [key: string]: unknown;
}

/**
 * Base class for every error the application throws on purpose.
 * Services throw these (never HttpException), so the same code works behind
 * HTTP, a message consumer or a future gRPC transport.
 */
export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: HttpStatus = HttpStatus.BAD_REQUEST,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundException extends AppException {
  constructor(
    resource: string,
    id?: string | number,
    code: ErrorCode = ErrorCode.NOT_FOUND,
  ) {
    super(
      code,
      id ? `${resource} '${id}' was not found` : `${resource} was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}

export class ConflictException extends AppException {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.CONFLICT,
    details?: ErrorDetail[],
  ) {
    super(code, message, HttpStatus.CONFLICT, details);
  }
}

/** A domain rule was broken, e.g. "a Chain can't be added to an earring variant". */
export class BusinessRuleException extends AppException {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.BUSINESS_RULE_VIOLATION,
    details?: ErrorDetail[],
  ) {
    super(code, message, HttpStatus.UNPROCESSABLE_ENTITY, details);
  }
}

export class ValidationException extends AppException {
  constructor(details: ErrorDetail[]) {
    super(
      ErrorCode.VALIDATION_FAILED,
      'The request has invalid fields',
      HttpStatus.BAD_REQUEST,
      details,
    );
  }
}
