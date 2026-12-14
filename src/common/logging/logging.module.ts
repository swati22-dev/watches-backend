import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { appConfig } from '../../config/configuration.js';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

/**
 * Structured JSON logs (pino). Every request gets a correlation id: taken from the
 * x-correlation-id header when a caller sends one, otherwise generated. It is echoed
 * back in the response header and body, and attached to every log line of the request,
 * so a call can be traced across services later.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (app: ConfigType<typeof appConfig>) => ({
        pinoHttp: {
          level: app.logLevel,
          genReqId: (req: IncomingMessage, res: ServerResponse) => {
            const incoming = req.headers[CORRELATION_ID_HEADER];
            const id =
              (Array.isArray(incoming) ? incoming[0] : incoming) ||
              randomUUID();
            res.setHeader(CORRELATION_ID_HEADER, id);
            return id;
          },
          customProps: () => ({ service: 'watches-backend' }),
          // Keep request lines short: no header dumps.
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              url: req.url,
            }),
            res: (res: { statusCode: number }) => ({
              statusCode: res.statusCode,
            }),
          },
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
            ],
            remove: true,
          },
          autoLogging: {
            ignore: (req: IncomingMessage) =>
              (req.url ?? '').includes('/health'),
          },
          transport: app.isProduction
            ? undefined
            : {
                target: 'pino-pretty',
                options: {
                  singleLine: true,
                  translateTime: 'SYS:HH:MM:ss.l',
                  ignore: 'pid,hostname',
                },
              },
        },
      }),
    }),
  ],
})
export class LoggingModule {}
