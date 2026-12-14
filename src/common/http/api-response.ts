import type { ErrorDetail } from '../errors/app.exception.js';

/**
 * The one response shape every endpoint returns.
 *
 * Success: { success: true,  data, meta?, correlationId, timestamp }
 * Error:   { success: false, error: { code, message, details? }, correlationId, timestamp, path }
 */
export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
  correlationId?: string;
  timestamp: string;
}

export interface ApiError {
  success: false;
  error: { code: string; message: string; details?: ErrorDetail[] };
  correlationId?: string;
  timestamp: string;
  path: string;
}
