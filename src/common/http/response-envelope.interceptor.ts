import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';
import type { ApiSuccess } from './api-response.js';
import { PaginatedResult } from './pagination.js';
import { RAW_RESPONSE } from './raw-response.decorator.js';

/** Wraps every successful HTTP response in the ApiSuccess envelope. */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const raw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (raw) return next.handle();

    const req = ctx.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      map((body): ApiSuccess<unknown> => {
        const base = {
          success: true as const,
          correlationId: req.id as string | undefined,
          timestamp: new Date().toISOString(),
        };
        if (body instanceof PaginatedResult)
          return { ...base, data: body.items, meta: { ...body.meta } };
        return { ...base, data: body ?? null };
      }),
    );
  }
}
