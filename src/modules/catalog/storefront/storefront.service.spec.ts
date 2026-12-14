import { PGlite } from '@electric-sql/pglite';
import type { DataSource, QueryRunner } from 'typeorm';
import { CreateCatalog1797230400000 } from '../../../database/migrations/1797230400000-CreateCatalog.js';
import { seedAmatus } from '../../../database/seeds/amatus.seed.js';
import { parseListingQuery } from './listing-query.js';
import { StorefrontRepository } from './storefront.repository.js';
import { StorefrontService } from './storefront.service.js';

/** The storefront service with its real SQL, on PGlite with the migration and the Amatus seed (no server needed). */
describe('StorefrontService (PGlite + Amatus)', () => {
  let db: PGlite;
  let service: StorefrontService;
  const list = (q: Record<string, unknown>) =>
    service.listProducts(parseListingQuery(q));
  const filters = (q: Record<string, unknown>) =>
    service.listFilters(parseListingQuery(q));
  const counts = async (q: Record<string, unknown>, key: string) =>
    Object.fromEntries(
      (await filters(q)).filters
        .find((f) => f.key === key)!
        .values.map((v) => [v.value, v.count]),
    );
  const rejects = (p: Promise<unknown>, code: string) =>
    expect(p).rejects.toMatchObject({ code });

  beforeAll(async () => {
    db = new PGlite();
    await new CreateCatalog1797230400000().up({
      query: (sql: string) => db.query(sql),
    } as unknown as QueryRunner);
    await seedAmatus((sql, params) => db.query(sql, params));
    // a second, draft product must never show on the storefront
    await db.query(
      `INSERT INTO products (code, slug, name, title, base_price, status) VALUES ('draft-watch', 'draft-watch', 'Draft', 'Draft', 999, 'draft')`,
    );
    await db.query(
      `UPDATE variants SET is_featured = true, plp_rank = 2 WHERE sku = 'AMT-MS-FS-BLS-BAR'`,
    );
    await db.query(
      `UPDATE variants SET is_featured = true, plp_rank = 1, card_title = 'AMATUS AB465' WHERE sku = 'AMT-MG-FG-GDG-BKG'`,
    );
    const dataSource = {
      query: async (sql: string, params?: unknown[]) =>
        (await db.query(sql, params)).rows,
    } as unknown as DataSource;
    service = new StorefrontService(new StorefrontRepository(dataSource));
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  describe('S1 products', () => {
    it('lists the active product as a card built from its default build', async () => {
      const res = await list({});
      expect(res.meta).toEqual({
        page: 1,
        pageSize: 24,
        total: 1,
        totalPages: 1,
      });
      expect(res.items[0]).toEqual({
        slug: 'amatus',
        code: 'amatus',
        title: 'Amatus',
        fromPrice: { amount: '1800.00', currency: 'GBP' },
        showFromPrice: true,
        variantCount: 90,
        badge: null,
        cardImage: '/renders/amatus/AMT-MS-CS-BKS-BAR/front.webp',
        cardSpecs: [
          { label: 'Dial', value: 'Black dial steel single' },
          { label: 'Strap', value: 'Metal bar' },
          { label: 'Case', value: 'Steel matt' },
          { label: 'Movement', value: null },
        ],
        defaultSku: 'AMT-MS-CS-BKS-BAR',
      });
    });

    it('needs one build to match all filters together (ADR-013)', async () => {
      const total = async (q: Record<string, unknown>) =>
        (await list(q)).meta.total;
      expect(
        await total({
          'attr[dial.colour]': 'blue',
          'attr[case.metal]': 'yg-pvd',
        }),
      ).toBe(1);
      // the gold case is only sold on leather: both values exist on Amatus, but never in one build
      expect(
        await total({
          'attr[case.metal]': 'yg-pvd',
          'attr[strap.material]': 'steel',
        }),
      ).toBe(0);
      expect(
        await total({
          'attr[case.metal]': 'yg-pvd,steel',
          'attr[strap.material]': 'steel',
        }),
      ).toBe(1);
    });

    it('filters on the from price and pages past the end', async () => {
      expect(
        (await list({ minPrice: '1800', maxPrice: '1800' })).meta.total,
      ).toBe(1);
      expect((await list({ minPrice: '1800.01' })).meta.total).toBe(0);
      const beyond = await list({ page: '3' });
      expect([beyond.items.length, beyond.meta.total]).toEqual([0, 1]);
    });
  });

  describe('S2 filters', () => {
    it('counts products per value', async () => {
      expect(await counts({}, 'dial.colour')).toEqual({
        black: 1,
        blue: 1,
        gold: 1,
        'off-white': 1,
        steel: 1,
      });
      const res = await filters({});
      expect(res.price).toEqual({
        min: { amount: '1800.00', currency: 'GBP' },
        max: { amount: '1800.00', currency: 'GBP' },
      });
      expect(res.filters.find((f) => f.key === 'case.metal')!.values).toEqual([
        { value: 'steel', label: 'Steel', count: 1 },
        { value: 'yg-pvd', label: 'Yellow gold PVD', count: 1 },
      ]);
    });

    it('applies the other filters to each count, and keeps a selected value at 0', async () => {
      expect(
        await counts({ 'attr[case.metal]': 'yg-pvd' }, 'strap.material'),
      ).toEqual({ leather: 1 });
      // its own filter does not narrow it
      expect(
        await counts({ 'attr[case.metal]': 'yg-pvd' }, 'case.metal'),
      ).toEqual({ steel: 1, 'yg-pvd': 1 });
      expect(
        await counts({ 'attr[strap.material]': 'steel' }, 'case.metal'),
      ).toEqual({ steel: 1 });
      expect(
        await counts(
          { 'attr[strap.material]': 'steel', 'attr[case.metal]': 'yg-pvd' },
          'case.metal',
        ),
      ).toEqual({ steel: 1, 'yg-pvd': 0 });
    });
  });

  describe('S3 featured', () => {
    it('lists featured builds in rank order', async () => {
      const res = await service.listFeatured(12);
      expect(res.map((f) => [f.sku, f.title])).toEqual([
        ['AMT-MG-FG-GDG-BKG', 'AMATUS AB465'],
        ['AMT-MS-FS-BLS-BAR', 'Amatus AMT-MS-FS-BLS-BAR'],
      ]);
      expect(res[1].summary).toEqual({
        case: 'Steel matt',
        bezel: 'Fluted steel',
        dial: 'Blue dial steel single',
        strap: 'Metal bar',
      });
      expect(await service.listFeatured(1)).toHaveLength(1);
    });
  });

  describe('S4 product', () => {
    it('returns steps with only the options builds use, engraving rules and the default build', async () => {
      const p = await service.getProduct('amatus');
      expect(
        p.steps.map((s) => [s.partType, s.label, s.options.length]),
      ).toEqual([
        ['dial', 'Dial', 10],
        ['case', 'Case', 2],
        ['bezel', 'Bezel', 4],
        ['strap', 'Bracelet / strap & clasp', 7],
      ]);
      expect(
        p.steps[0].options.find((o) => o.key === 'apex-dial.blue-steel'),
      ).toMatchObject({
        displayName: 'Blue dial steel single',
        partName: 'Apex Dial',
        attributes: { colour: 'blue', indexes: 'steel' },
      });
      expect(p.engraving!.surcharge).toEqual({
        amount: '0.00',
        currency: 'GBP',
      });
      expect(p.engraving!.locations.map((l) => l.code)).toEqual([
        'dial',
        'back',
        'side',
      ]);
      expect(p.defaultVariant).toMatchObject({
        sku: 'AMT-MS-CS-BKS-BAR',
        selection: {
          dial: 'apex-dial.black-steel',
          case: 'modus-case.matte-steel',
          bezel: 'chamfered-bezel.chamfered-steel',
          strap: 'metal-bar-bracelet.steel-polished-steel-bars',
        },
        price: { amount: '1800.00', currency: 'GBP' },
        leadTimeWeeks: 4,
      });
      expect(p.leadTimes).toEqual({ standardWeeks: 4, engravedWeeks: 6 });
    });

    it('hides unknown, malformed and draft products', async () => {
      await rejects(service.getProduct('nope'), 'NOT_FOUND');
      await rejects(service.getProduct('Bad Slug!'), 'NOT_FOUND');
      await rejects(service.getProduct('draft-watch'), 'NOT_FOUND');
    });
  });

  describe('S5 configurator', () => {
    it('narrows the steps after a pick', async () => {
      const c = await service.configure('amatus', {
        case: 'modus-case.matte-yg-pvd',
      });
      expect([c.complete, c.matchingBuilds, c.variant]).toEqual([
        false,
        20,
        null,
      ]);
      expect(c.steps.find((s) => s.partType === 'bezel')!.available).toEqual([
        'chamfered-bezel.chamfered-yg-pvd',
        'fluted-bezel.fluted-yg-pvd',
      ]);
    });

    it('resolves the build when every step is picked, and ignores empty picks', async () => {
      const c = await service.configure('amatus', {
        dial: 'apex-dial.blue-steel',
        case: 'modus-case.matte-steel',
        bezel: 'fluted-bezel.fluted-steel',
        strap: 'metal-bar-bracelet.steel-polished-steel-bars',
      });
      expect(c.variant).toMatchObject({
        sku: 'AMT-MS-FS-BLS-BAR',
        price: { amount: '1800.00', currency: 'GBP' },
        leadTimeWeeks: 4,
      });
      expect(
        (await service.configure('amatus', { dial: '' })).matchingBuilds,
      ).toBe(90);
    });

    it('rejects unknown steps, unknown keys and keys of another step', async () => {
      await rejects(
        service.configure('amatus', { crown: 'x.y' }),
        'INVALID_SELECTION',
      );
      await rejects(
        service.configure('amatus', { dial: 'apex-dial.purple' }),
        'INVALID_SELECTION',
      );
      await rejects(
        service.configure('amatus', { dial: 'modus-case.matte-steel' }),
        'INVALID_SELECTION',
      );
      await rejects(
        service.configure('amatus', {
          dial: ['apex-dial.blue-steel', 'apex-dial.black-steel'],
        }),
        'INVALID_SELECTION',
      );
    });
  });

  describe('S6 variant', () => {
    it('returns a build by SKU', async () => {
      expect(await service.getVariant('AMT-MS-FS-BLS-BAR')).toMatchObject({
        sku: 'AMT-MS-FS-BLS-BAR',
        productSlug: 'amatus',
        selection: { dial: 'apex-dial.blue-steel' },
        leadTimeWeeks: 4,
      });
      await rejects(service.getVariant('AMT-NOPE'), 'NOT_FOUND');
      await rejects(service.getVariant('amt-ms-fs-bls-bar'), 'NOT_FOUND');
    });
  });

  describe('S7 quote', () => {
    it('prices a build with engraving and uses the engraved lead time', async () => {
      const q = await service.quote('amatus', {
        sku: 'AMT-MS-FS-BLS-BAR',
        engravings: [
          { location: 'dial', font: 'font-2', text: 'AMATUS' },
          { location: 'back', text: 'For J, 2026' },
        ],
      });
      expect(q).toEqual({
        sku: 'AMT-MS-FS-BLS-BAR',
        lines: [
          { label: 'Watch', amount: '1800.00' },
          { label: 'Engraving', amount: '0.00' },
        ],
        total: { amount: '1800.00', currency: 'GBP' },
        leadTimeWeeks: 6,
        engravings: [
          { location: 'dial', font: 'font-2', text: 'AMATUS' },
          { location: 'back', font: 'font-1', text: 'For J, 2026' },
        ],
      });
    });

    it('uses the build price and the standard lead time without engraving', async () => {
      await db.query(
        `UPDATE variants SET price = 1950.5 WHERE sku = 'AMT-MG-FG-GDG-BKG'`,
      );
      const q = await service.quote('amatus', { sku: 'AMT-MG-FG-GDG-BKG' });
      expect([q.total, q.leadTimeWeeks, q.lines.length]).toEqual([
        { amount: '1950.50', currency: 'GBP' },
        4,
        1,
      ]);
    });

    it('rejects bad engraving, unknown SKUs and SKUs of another product', async () => {
      await expect(
        service.quote('amatus', {
          sku: 'AMT-MS-FS-BLS-BAR',
          engravings: [{ location: 'dial', text: 'ELEVENCHARS' }],
        }),
      ).rejects.toMatchObject({
        code: 'ENGRAVING_INVALID',
        details: [{ location: 'dial', reason: 'TEXT_TOO_LONG', maxChars: 10 }],
      });
      await rejects(service.quote('amatus', { sku: 'AMT-NOPE' }), 'NOT_FOUND');
      await db.query(
        `INSERT INTO products (code, slug, name, title, base_price, status, variant_count) VALUES ('other', 'other', 'Other', 'Other', 100, 'active', 1)`,
      );
      await rejects(
        service.quote('other', { sku: 'AMT-MS-FS-BLS-BAR' }),
        'INVALID_SELECTION',
      );
    });
  });
});
