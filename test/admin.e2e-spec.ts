import type { ConfigType } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { appConfig } from '../src/config/configuration.js';

/**
 * Admin API + screen over HTTP against the .env database. Works on its own records (codes ending in `-e2e`)
 * and removes them afterwards, so the Amatus sample stays as it was.
 */
describe('Admin (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const server = () => app.getHttpServer();
  const admin = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) => request(server())[method](`/api/v1/admin${path}`);

  const cleanup = async () => {
    await db.query(`DELETE FROM products WHERE code = 'orbit-e2e'`);
    await db.query(
      `DELETE FROM parts WHERE code IN ('orbit-dial-e2e', 'orbit-case-e2e')`,
    );
    await db.query(
      `DELETE FROM part_types WHERE code IN ('dial-e2e', 'case-e2e')`,
    );
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, app.get<ConfigType<typeof appConfig>>(appConfig.KEY));
    await app.init();
    db = app.get(DataSource);
    await cleanup();
  });

  afterAll(async () => {
    if (db) await cleanup();
    await app?.close();
  });

  it('serves the admin screen at /admin', async () => {
    const page = await request(server()).get('/admin/').expect(200);
    expect(page.text).toContain('Watches admin');
    expect(page.headers['content-type']).toMatch(/html/);
    await request(server())
      .get('/admin/app.js')
      .expect(200)
      .expect('content-type', /javascript/);
    await request(server()).get('/admin').expect(301);
  });

  it('builds a product from scratch, publishes it, and the storefront shows it', async () => {
    const dialType = (
      await admin('post', '/part-types')
        .send({ code: 'dial-e2e', name: 'Dial (e2e)', sortOrder: 90 })
        .expect(201)
    ).body.data;
    const caseType = (
      await admin('post', '/part-types')
        .send({ code: 'case-e2e', name: 'Case (e2e)', sortOrder: 91 })
        .expect(201)
    ).body.data;

    const dial = (
      await admin('post', '/parts')
        .send({
          partTypeId: dialType.id,
          code: 'orbit-dial-e2e',
          name: 'Orbit Dial',
        })
        .expect(201)
    ).body.data;
    for (const [code, colour] of [
      ['blue', 'blue'],
      ['black', 'black'],
    ])
      await admin('post', `/parts/${dial.id}/values`)
        .send({
          code,
          label: `${colour} dial`,
          displayName: colour,
          attributes: { colour },
        })
        .expect(201);
    const kase = (
      await admin('post', '/parts')
        .send({
          partTypeId: caseType.id,
          code: 'orbit-case-e2e',
          name: 'Orbit Case',
        })
        .expect(201)
    ).body.data;
    await admin('post', `/parts/${kase.id}/values`)
      .send({
        code: 'steel',
        label: 'Steel',
        displayName: 'Steel',
        attributes: { metal: 'steel' },
      })
      .expect(201);

    const product = (
      await admin('post', '/products')
        .send({
          code: 'orbit-e2e',
          slug: 'orbit-e2e',
          name: 'Orbit',
          title: 'Orbit',
          basePrice: '990',
          plp: { cardSpecs: ['Dial (e2e)'] },
        })
        .expect(201)
    ).body.data;
    expect(product).toMatchObject({
      status: 'draft',
      basePrice: '990.00',
      steps: [],
    });

    const stepped = (
      await admin('put', `/products/${product.id}/steps`)
        .send({
          updatedAt: product.updatedAt,
          steps: [
            { partTypeId: dialType.id, label: 'Dial', sortOrder: 1 },
            { partTypeId: caseType.id, label: 'Case', sortOrder: 2 },
          ],
        })
        .expect(200)
    ).body.data;

    const bulk = await admin('post', `/products/${product.id}/variants/bulk`)
      .send({
        variants: [
          {
            sku: 'ORB-BL-E2E',
            selection: {
              'dial-e2e': 'orbit-dial-e2e.blue',
              'case-e2e': 'orbit-case-e2e.steel',
            },
            isDefault: true,
          },
          {
            sku: 'ORB-BK-E2E',
            selection: {
              'dial-e2e': 'orbit-dial-e2e.black',
              'case-e2e': 'orbit-case-e2e.steel',
            },
            price: '1050',
          },
        ],
      })
      .expect(201);
    expect(bulk.body.data).toEqual({
      created: 2,
      fromPrice: '990.00',
      variantCount: 2,
      facetSets: 0,
    });

    await admin('post', `/products/${product.id}/publish`).expect(200);
    const card = (
      await request(server()).get('/api/v1/products/orbit-e2e').expect(200)
    ).body.data;
    expect(card).toMatchObject({
      defaultVariant: { sku: 'ORB-BL-E2E' },
      steps: [{ partType: 'dial-e2e' }, { partType: 'case-e2e' }],
    });
    expect(stepped.steps).toHaveLength(2);
  });

  it('maps conflicts and bad input to the agreed error codes', async () => {
    const [product] = await db.query(
      `SELECT id FROM products WHERE code = 'orbit-e2e'`,
    );
    const fresh = (await admin('get', `/products/${product.id}`).expect(200))
      .body.data;

    // stale updatedAt
    const stale = await admin('patch', `/products/${product.id}`)
      .send({ title: 'X', updatedAt: '2000-01-01T00:00:00.000Z' })
      .expect(409);
    expect(stale.body.error.code).toBe('CONCURRENT_UPDATE');
    // code cannot change; unknown fields are refused
    const code = await admin('patch', `/products/${product.id}`)
      .send({ code: 'other', updatedAt: fresh.updatedAt })
      .expect(400);
    expect(code.body.error.details).toEqual([
      expect.objectContaining({ field: 'code' }),
    ]);
    // duplicate SKU from the database, mapped by the error filter
    const dup = await admin('post', `/products/${product.id}/variants`)
      .send({
        sku: 'ORB-BL-E2E',
        selection: {
          'dial-e2e': 'orbit-dial-e2e.black',
          'case-e2e': 'orbit-case-e2e.steel',
        },
      })
      .expect(409);
    expect(dup.body.error).toMatchObject({
      code: 'DUPLICATE_VALUE',
      message: 'A build with this SKU already exists',
    });
    // incomplete selection, bad ids, active product delete
    expect(
      (
        await admin('post', `/products/${product.id}/variants`)
          .send({ sku: 'ORB-X-E2E', selection: {} })
          .expect(422)
      ).body.error.code,
    ).toBe('INCOMPLETE_VARIANT');
    expect(
      (await admin('get', '/products/abc').expect(400)).body.error.code,
    ).toBe('VALIDATION_FAILED');
    expect(
      (await admin('get', '/products/99999999').expect(404)).body.error.code,
    ).toBe('NOT_FOUND');
    expect(
      (await admin('delete', `/products/${product.id}`).expect(409)).body.error
        .code,
    ).toBe('PRODUCT_ACTIVE');
    // a part whose options builds use cannot be deleted
    const [part] = await db.query(
      `SELECT id FROM parts WHERE code = 'orbit-dial-e2e'`,
    );
    const inUse = await admin('delete', `/parts/${part.id}`).expect(409);
    expect(inUse.body.error).toMatchObject({
      code: 'REFERENCE_IN_USE',
      details: [{ usedBy: ['ORB-BK-E2E', 'ORB-BL-E2E'], total: 2 }],
    });
  });

  it('edits a build and keeps the derived price right', async () => {
    const [v] = await db.query(
      `SELECT id FROM variants WHERE sku = 'ORB-BL-E2E'`,
    );
    const build = (await admin('get', `/variants/${v.id}`).expect(200)).body
      .data;
    const cheaper = (
      await admin('patch', `/variants/${v.id}`)
        .send({ price: '899.50', updatedAt: build.updatedAt })
        .expect(200)
    ).body.data;
    expect(cheaper.effectivePrice).toBe('899.50');
    const list = (
      await request(server()).get('/api/v1/products?pageSize=60').expect(200)
    ).body.data;
    expect(
      list.find((p: { slug: string }) => p.slug === 'orbit-e2e').fromPrice,
    ).toEqual({ amount: '899.50', currency: 'GBP' });
  });

  it('archives and deletes the product with its builds', async () => {
    const [product] = await db.query(
      `SELECT id FROM products WHERE code = 'orbit-e2e'`,
    );
    await admin('post', `/products/${product.id}/archive`).expect(200);
    await request(server()).get('/api/v1/products/orbit-e2e').expect(404);
    await admin('delete', `/products/${product.id}`).expect(204);
    expect(
      await db.query(`SELECT 1 FROM variants WHERE sku LIKE 'ORB-%-E2E'`),
    ).toEqual([]);
  });
});
