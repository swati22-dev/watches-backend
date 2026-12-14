import type { ConfigType } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { appConfig } from '../src/config/configuration.js';

/** Storefront S1–S7 over HTTP. Needs the database from .env with migrations and `npm run seed:amatus` applied. */
describe('Storefront (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const get = (url: string) =>
    request(app.getHttpServer()).get(`/api/v1${url}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, app.get<ConfigType<typeof appConfig>>(appConfig.KEY));
    await app.init();
    db = app.get(DataSource);
    await db.query(
      `UPDATE variants SET is_featured = true, plp_rank = 1 WHERE sku = 'AMT-MS-FS-BLS-BAR'`,
    );
  });

  afterAll(async () => {
    await db?.query(
      `UPDATE variants SET is_featured = false, plp_rank = NULL WHERE sku = 'AMT-MS-FS-BLS-BAR'`,
    );
    await app?.close();
  });

  it('S1 lists cards in the envelope with page meta and cache headers', async () => {
    const res = await get('/products').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      meta: { page: 1, pageSize: 24, total: 1, totalPages: 1 },
    });
    expect(res.body.data[0]).toMatchObject({
      slug: 'amatus',
      fromPrice: { amount: '1800.00', currency: 'GBP' },
      defaultSku: 'AMT-MS-CS-BKS-BAR',
    });
    expect(res.headers['cache-control']).toBe(
      'public, max-age=60, stale-while-revalidate=300',
    );
    expect(res.headers.etag).toMatch(/^W\/"/);
  });

  it('S1 answers 304 to a matching If-None-Match, although the envelope timestamp changes', async () => {
    const first = await get('/products').expect(200);
    await get('/products').set('If-None-Match', first.headers.etag).expect(304);
  });

  it('S1 reads attr[...] filters from the URL (one build must match all)', async () => {
    const hit = await get(
      '/products?attr[dial.colour]=blue,black&attr[case.metal]=yg-pvd',
    ).expect(200);
    expect(hit.body.meta.total).toBe(1);
    const miss = await get(
      '/products?attr[case.metal]=yg-pvd&attr[strap.material]=steel',
    ).expect(200);
    expect(miss.body.meta.total).toBe(0);
  });

  it('S1 rejects unknown filters and parameters with field details', async () => {
    const res = await get(
      '/products?attr[case.colour]=red&pageSize=100&foo=1',
    ).expect(400);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_FAILED' },
    });
    expect(
      res.body.error.details
        .map((d: { field: string }) => d.field)
        .sort((a: string, b: string) => a.localeCompare(b)),
    ).toEqual(['attr[case.colour]', 'foo', 'pageSize']);
  });

  it('S2 returns filter counts and the price range', async () => {
    const res = await get('/products/filters?attr[case.metal]=yg-pvd').expect(
      200,
    );
    const strap = res.body.data.filters.find(
      (f: { key: string }) => f.key === 'strap.material',
    );
    expect(strap.values).toEqual([
      { value: 'leather', label: 'Leather', count: 1 },
    ]);
    expect(res.body.data.price.min).toEqual({
      amount: '1800.00',
      currency: 'GBP',
    });
  });

  it('S3 lists featured builds and validates limit', async () => {
    const res = await get('/featured-variants?limit=5').expect(200);
    expect(res.body.data.map((f: { sku: string }) => f.sku)).toEqual([
      'AMT-MS-FS-BLS-BAR',
    ]);
    await get('/featured-variants?limit=0').expect(400);
  });

  it('S4 returns the PDP shell; unknown slugs are 404', async () => {
    const res = await get('/products/amatus').expect(200);
    expect(
      res.body.data.steps.map((s: { partType: string }) => s.partType),
    ).toEqual(['dial', 'case', 'bezel', 'strap']);
    expect(res.body.data.defaultVariant.sku).toBe('AMT-MS-CS-BKS-BAR');
    const missing = await get('/products/nope').expect(404);
    expect(missing.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: "Product 'nope' was not found",
    });
    expect(missing.headers['cache-control']).toBeUndefined();
  });

  it('S5 narrows and resolves from query picks; bad picks are 422', async () => {
    const partial = await get(
      '/products/amatus/configurator?case=modus-case.matte-yg-pvd',
    ).expect(200);
    expect(partial.body.data).toMatchObject({
      complete: false,
      matchingBuilds: 20,
      variant: null,
    });
    const full = await get(
      '/products/amatus/configurator?dial=apex-dial.blue-steel&case=modus-case.matte-steel&bezel=fluted-bezel.fluted-steel&strap=metal-bar-bracelet.steel-polished-steel-bars',
    ).expect(200);
    expect(full.body.data.variant.sku).toBe('AMT-MS-FS-BLS-BAR');
    const bad = await get('/products/amatus/configurator?crown=x.y').expect(
      422,
    );
    expect(bad.body.error).toMatchObject({
      code: 'INVALID_SELECTION',
      details: [{ field: 'crown' }],
    });
  });

  it('S6 returns a build by SKU', async () => {
    const res = await get('/variants/AMT-MS-FS-BLS-BAR').expect(200);
    expect(res.body.data).toMatchObject({
      productSlug: 'amatus',
      price: { amount: '1800.00', currency: 'GBP' },
    });
    await get('/variants/AMT-NOPE').expect(404);
  });

  it('S7 quotes with engraving, without cache headers', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/products/amatus/quote')
      .send({
        sku: 'AMT-MS-FS-BLS-BAR',
        engravings: [{ location: 'dial', font: 'font-2', text: 'AMATUS' }],
      })
      .expect(200);
    expect(res.body.data).toMatchObject({
      total: { amount: '1800.00', currency: 'GBP' },
      leadTimeWeeks: 6,
    });
    expect(res.headers['cache-control']).toBeUndefined();
  });

  it('S7 rejects bad bodies (400) and engraving rule breaks (422)', async () => {
    const post = (body: object) =>
      request(app.getHttpServer())
        .post('/api/v1/products/amatus/quote')
        .send(body);
    const bad = await post({ sku: 'lower', extra: 1 }).expect(400);
    expect(
      bad.body.error.details
        .map((d: { field: string }) => d.field)
        .sort((a: string, b: string) => a.localeCompare(b)),
    ).toEqual(['extra', 'sku']);
    const rule = await post({
      sku: 'AMT-MS-FS-BLS-BAR',
      engravings: [{ location: 'side', font: 'font-2', text: 'X' }],
    }).expect(422);
    expect(rule.body.error).toMatchObject({
      code: 'ENGRAVING_INVALID',
      details: [{ location: 'side', reason: 'FONT_NOT_ALLOWED' }],
    });
  });
});
