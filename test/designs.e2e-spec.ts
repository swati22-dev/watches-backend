import type { ConfigType } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { appConfig } from '../src/config/configuration.js';

/** Saved designs (S8–S9) over HTTP against the .env database. Deletes the designs it makes. */
describe('Designs (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const made: string[] = [];
  const server = () => app.getHttpServer();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, app.get<ConfigType<typeof appConfig>>(appConfig.KEY));
    await app.init();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    if (db && made.length)
      await db.query(`DELETE FROM designs WHERE code = ANY($1)`, [made]);
    await app?.close();
  });

  it('saves a design and opens it from its code, engraving included', async () => {
    const res = await request(server())
      .post('/api/v1/products/amatus/designs')
      .send({
        sku: 'AMT-MS-CS-BKS-BAR',
        engravings: [{ location: 'back', text: 'J & M' }],
      })
      .expect(201);
    const design = res.body.data;
    made.push(design.code);
    expect(res.body.success).toBe(true);
    expect(design).toMatchObject({
      productSlug: 'amatus',
      sku: 'AMT-MS-CS-BKS-BAR',
      engravings: [{ location: 'back', font: 'font-1', text: 'J & M' }],
      available: true,
    });
    expect(design.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);

    const read = await request(server())
      .get(`/api/v1/designs/${design.code}`)
      .expect(200)
      .expect('cache-control', /public|no-store/);
    expect(read.body.data).toEqual(design);
  });

  it('answers with the usual error codes', async () => {
    const bad = await request(server())
      .post('/api/v1/products/amatus/designs')
      .send({
        sku: 'AMT-MS-CS-BKS-BAR',
        engravings: [{ location: 'dial', text: 'Far too long text' }],
      })
      .expect(422);
    expect(bad.body.error.code).toBe('ENGRAVING_INVALID');
    await request(server())
      .post('/api/v1/products/amatus/designs')
      .send({ sku: 'not a sku' })
      .expect(400);
    await request(server())
      .post('/api/v1/products/amatus/designs')
      .send({ sku: 'AMT-NOPE' })
      .expect(404);
    const missing = await request(server())
      .get('/api/v1/designs/ABCDEFGH')
      .expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });
});
