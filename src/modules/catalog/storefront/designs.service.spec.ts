import {
  createTestDb,
  type PgliteSqlDb,
} from '../../../database/testing/pglite-db.js';
import {
  DESIGN_CODE,
  DESIGN_CODE_CHARS,
  DesignsService,
  newDesignCode,
} from './designs.service.js';

/** Saved designs (S8–S9) with their real SQL, on PGlite with the Amatus sample. */
describe('DesignsService (PGlite + Amatus)', () => {
  let db: PgliteSqlDb;
  let service: DesignsService;
  const SKU = 'AMT-MS-CS-BKS-BAR';
  const rejects = (p: Promise<unknown>, code: string) =>
    expect(p).rejects.toMatchObject({ code });

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    service = new DesignsService(db);
  }, 60_000);

  afterAll(async () => {
    await db?.pg.close();
  });

  it('makes unambiguous 8-character codes', () => {
    expect(DESIGN_CODE_CHARS).not.toMatch(/[01OI]/);
    for (let i = 0; i < 200; i++) expect(newDesignCode()).toMatch(DESIGN_CODE);
  });

  it('saves a build with its engravings and reads it back by code', async () => {
    const made = await service.create('amatus', {
      sku: SKU,
      engravings: [
        { location: 'back', text: '  J & M  ' },
        { location: 'dial', font: 'font-2', text: 'Ten' },
        { location: 'side', text: '   ' }, // empty: no engraving there
      ],
    });
    expect(made).toMatchObject({
      productSlug: 'amatus',
      sku: SKU,
      available: true,
      engravings: [
        { location: 'back', font: 'font-1', text: 'J & M' },
        { location: 'dial', font: 'font-2', text: 'Ten' },
      ],
    });
    expect(made.code).toMatch(DESIGN_CODE);
    expect(await service.get(made.code)).toEqual(made);
  });

  it('saves a design without engraving', async () => {
    const made = await service.create('amatus', { sku: SKU });
    expect(made.engravings).toEqual([]);
    expect((await service.get(made.code)).engravings).toEqual([]);
  });

  it('gives every save its own code', async () => {
    const a = await service.create('amatus', { sku: SKU });
    const b = await service.create('amatus', { sku: SKU });
    expect(a.code).not.toBe(b.code);
  });

  it('refuses engraving the S7 rules refuse, reporting every problem', async () => {
    const err = (await service
      .create('amatus', {
        sku: SKU,
        engravings: [
          { location: 'dial', text: 'Far too long text' },
          { location: 'back', font: 'font-2', text: 'Hi' },
          { location: 'strap', text: 'Hi' },
        ],
      })
      .catch((e: unknown) => e)) as {
      code: string;
      details: { location: string; reason: string }[];
    };
    expect(err.code).toBe('ENGRAVING_INVALID');
    expect(err.details.map((d) => d.reason).sort()).toEqual([
      'FONT_NOT_ALLOWED',
      'TEXT_TOO_LONG',
      'UNKNOWN_LOCATION',
    ]);
    expect(
      (await db.query('SELECT count(*)::int AS n FROM designs'))[0].n,
    ).toBe(4);
  });

  it('refuses unknown products and builds, and builds of another product', async () => {
    await rejects(service.create('nope', { sku: SKU }), 'NOT_FOUND');
    await rejects(service.create('Bad Slug', { sku: SKU }), 'NOT_FOUND');
    await rejects(service.create('amatus', { sku: 'AMT-NOPE' }), 'NOT_FOUND');
    await db.query(
      `INSERT INTO products (code, slug, name, title, base_price, status, variant_count) VALUES ('other', 'other', 'Other', 'Other', 1, 'active', 1)`,
    );
    await rejects(service.create('other', { sku: SKU }), 'INVALID_SELECTION');
    await db.query(`DELETE FROM products WHERE slug = 'other'`);
  });

  it('refuses inactive builds and hidden products', async () => {
    await db.query(`UPDATE variants SET status = 'inactive' WHERE sku = $1`, [
      'AMT-MS-FS-BLS-BAR',
    ]);
    await rejects(
      service.create('amatus', { sku: 'AMT-MS-FS-BLS-BAR' }),
      'NOT_FOUND',
    );
    await db.query(`UPDATE variants SET status = 'active' WHERE sku = $1`, [
      'AMT-MS-FS-BLS-BAR',
    ]);
  });

  it('marks a design unavailable once its build is inactive, and 404s once the product is hidden', async () => {
    const { code } = await service.create('amatus', { sku: SKU });
    await db.query(`UPDATE variants SET status = 'inactive' WHERE sku = $1`, [
      SKU,
    ]);
    expect((await service.get(code)).available).toBe(false);
    await db.query(
      `UPDATE products SET status = 'archived' WHERE slug = 'amatus'`,
    );
    await rejects(service.get(code), 'NOT_FOUND');
    await db.query(
      `UPDATE products SET status = 'active' WHERE slug = 'amatus'`,
    );
    await db.query(`UPDATE variants SET status = 'active' WHERE sku = $1`, [
      SKU,
    ]);
  });

  it('404s on unknown and malformed codes', async () => {
    await rejects(service.get('ABCDEFGH'), 'NOT_FOUND');
    await rejects(service.get('abc'), 'NOT_FOUND');
    await rejects(service.get('ABCDEFG0'), 'NOT_FOUND');
  });

  it('drops a build’s designs when the build is deleted', async () => {
    const id = (
      await db.query<{ id: number }>(
        `SELECT id FROM variants WHERE sku = 'AMT-MS-FS-BLS-BAR'`,
      )
    )[0].id;
    const { code } = await service.create('amatus', {
      sku: 'AMT-MS-FS-BLS-BAR',
    });
    await db.query(`DELETE FROM variants WHERE id = $1`, [id]);
    await rejects(service.get(code), 'NOT_FOUND');
  });
});
