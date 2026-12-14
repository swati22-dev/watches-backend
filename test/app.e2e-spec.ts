import type { ConfigType } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { appConfig } from '../src/config/configuration.js';

// Needs the local Postgres from .env (TypeORM connects on startup).
describe('App (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, app.get<ConfigType<typeof appConfig>>(appConfig.KEY));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/health/ready reports the database as up', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/ready')
      .expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info.database.status).toBe('up');
  });

  it('echoes the caller correlation id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/live')
      .set('x-correlation-id', 'test-123')
      .expect(200);
    expect(res.headers['x-correlation-id']).toBe('test-123');
  });

  it('returns the error envelope for an unknown route', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'NOT_FOUND' },
      path: '/api/v1/does-not-exist',
    });
    expect(res.body.correlationId).toBeTruthy();
  });
});
