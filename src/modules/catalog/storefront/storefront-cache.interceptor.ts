import { createHash } from 'node:crypto';
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { Request, Response } from 'express';
import { map, type Observable } from 'rxjs';
import { appConfig } from '../../../config/configuration.js';

/**
 * Storefront GET caching (api-design.md §1): `Cache-Control: public, max-age, stale-while-revalidate` and a weak ETag
 * over the payload only. The envelope's timestamp and correlation id change on every call, so Express's own ETag
 * would never match; with this one set, Express answers a matching If-None-Match with 304.
 */
@Injectable()
export class StorefrontCacheInterceptor implements NestInterceptor {
  constructor(
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.method !== 'GET') return next.handle();
    const res = ctx.switchToHttp().getResponse<Response>();
    const maxAge = this.app.storefrontCacheSeconds;
    return next.handle().pipe(
      map((body: unknown) => {
        const hash = createHash('sha1')
          .update(JSON.stringify(body ?? null))
          .digest('base64url')
          .slice(0, 27);
        res.setHeader('ETag', `W/"${hash}"`);
        res.setHeader(
          'Cache-Control',
          maxAge > 0
            ? `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 5}`
            : 'no-store',
        );
        return body;
      }),
    );
  }
}
