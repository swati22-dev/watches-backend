import type { ValidationError } from 'class-validator';
import { type ErrorDetail, ValidationException } from './app.exception.js';

/** Flattens nested class-validator errors into `{ field: 'variants[0].qty', message }` entries. */
export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): ErrorDetail[] {
  return errors.flatMap((e) => {
    const field = parent
      ? /^\d+$/.test(e.property)
        ? `${parent}[${e.property}]`
        : `${parent}.${e.property}`
      : e.property;
    const own: ErrorDetail[] = Object.values(e.constraints ?? {}).map(
      (message) => ({ field, message }),
    );
    return own.concat(flattenValidationErrors(e.children ?? [], field));
  });
}

export const validationExceptionFactory = (errors: ValidationError[]) =>
  new ValidationException(flattenValidationErrors(errors));
