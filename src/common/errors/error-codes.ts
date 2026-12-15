/**
 * Stable, machine-readable error codes returned in `error.code` (see .claude/context/api-design.md §4).
 * Clients branch on these, never on the message text. Add codes; never rename or reuse one.
 */
export const ErrorCode = {
  // generic
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  BAD_REQUEST: 'BAD_REQUEST',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BUSINESS_RULE_VIOLATION: 'BUSINESS_RULE_VIOLATION',
  CONCURRENT_UPDATE: 'CONCURRENT_UPDATE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  // database constraint violations (mapped from Postgres SQLSTATE)
  DUPLICATE_VALUE: 'DUPLICATE_VALUE',
  REFERENCE_NOT_FOUND: 'REFERENCE_NOT_FOUND',
  REFERENCE_IN_USE: 'REFERENCE_IN_USE',
  CONSTRAINT_VIOLATION: 'CONSTRAINT_VIOLATION',
  // catalogue / storefront
  INVALID_SELECTION: 'INVALID_SELECTION',
  ENGRAVING_INVALID: 'ENGRAVING_INVALID',
  // catalogue admin
  INCOMPLETE_VARIANT: 'INCOMPLETE_VARIANT',
  BULK_INVALID: 'BULK_INVALID',
  PRODUCT_NOT_PUBLISHABLE: 'PRODUCT_NOT_PUBLISHABLE',
  PRODUCT_ACTIVE: 'PRODUCT_ACTIVE',
  STEP_ADD_WITH_VARIANTS: 'STEP_ADD_WITH_VARIANTS',
} as const;

export type ErrorCode =
  (typeof ErrorCode)[keyof typeof ErrorCode] | (string & {});
