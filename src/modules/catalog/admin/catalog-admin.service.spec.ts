import {
  createTestDb,
  type PgliteSqlDb,
} from '../../../database/testing/pglite-db.js';
import { PartTypesAdminService } from './part-types.admin.service.js';
import { PartsAdminService } from './parts.admin.service.js';
import { ProductsAdminService } from './products.admin.service.js';
import { VariantsAdminService } from './variants.admin.service.js';

type Row = Record<string, any>;

/** Admin rules (api-design.md §3) with their real SQL, on PGlite with the Amatus sample. */
describe('catalogue admin services (PGlite + Amatus)', () => {
  let db: PgliteSqlDb;
  let partTypes: PartTypesAdminService;
  let parts: PartsAdminService;
  let products: ProductsAdminService;
  let variants: VariantsAdminService;
  const one = async (sql: string, params?: unknown[]): Promise<Row> =>
    (await db.query(sql, params))[0];
  const id = async (table: string, where: string, params: unknown[]) =>
    (await one(`SELECT id FROM ${table} WHERE ${where}`, params)).id as number;
  const rejects = (p: Promise<unknown>, code: string) =>
    expect(p).rejects.toMatchObject({ code });
  const STALE = '2000-01-01T00:00:00.000Z';

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    partTypes = new PartTypesAdminService(db);
    parts = new PartsAdminService(db);
    products = new ProductsAdminService(db);
    variants = new VariantsAdminService(db);
  }, 60_000);

  afterAll(async () => {
    await db?.pg.close();
  });

  describe('part types', () => {
    it('lists, creates, updates with a fresh updatedAt and refuses a stale one', async () => {
      const list = (await partTypes.list()) as Row[];
      expect(list.map((t) => [t.code, t.partCount])).toEqual([
        ['case', 1],
        ['bezel', 2],
        ['dial', 1],
        ['strap', 3],
      ]);
      const crown = (await partTypes.create({
        code: 'crown',
        name: 'Crown',
        sortOrder: 9,
      })) as Row;
      const renamed = (await partTypes.update(crown.id, {
        name: 'Crown & stem',
        updatedAt: crown.updatedAt,
      })) as Row;
      expect(renamed.name).toBe('Crown & stem');
      await rejects(
        partTypes.update(crown.id, { name: 'X', updatedAt: STALE }),
        'CONCURRENT_UPDATE',
      );
      await rejects(
        partTypes.update(99999, { name: 'X', updatedAt: STALE }),
        'NOT_FOUND',
      );
      await partTypes.remove(crown.id);
    });

    it('refuses to delete a part type in use, naming its users', async () => {
      const dial = await id('part_types', 'code = $1', ['dial']);
      await expect(partTypes.remove(dial)).rejects.toMatchObject({
        code: 'REFERENCE_IN_USE',
        details: [{ usedBy: ['part apex-dial', 'product amatus'], total: 2 }],
      });
    });
  });

  describe('parts and options', () => {
    it('lists with filters and returns a part with its options and build counts', async () => {
      const page = await parts.list({
        page: 1,
        pageSize: 50,
        partType: 'strap',
      });
      expect(page.items.map((p: Row) => p.code)).toEqual([
        'metal-bar-bracelet',
        'metal-rivet-bracelet',
        'leather-strap',
      ]);
      expect(
        (await parts.list({ page: 1, pageSize: 50, q: 'BEZEL' })).meta.total,
      ).toBe(2);
      const dial = (await parts.get(
        await id('parts', 'code = $1', ['apex-dial']),
      )) as Row;
      expect(dial.values).toHaveLength(10);
      expect(
        dial.values.find((v: Row) => v.key === 'apex-dial.blue-steel'),
      ).toMatchObject({
        buildCount: 8,
        attributes: { colour: 'blue', indexes: 'steel' },
      });
    });

    it('refreshes listing filters when option attributes change', async () => {
      const partId = await id('parts', 'code = $1', ['apex-dial']);
      const valueId = await id('part_values', 'part_id = $1 AND code = $2', [
        partId,
        'blue-steel',
      ]);
      const before = (await parts.get(partId)) as Row;
      const value = before.values.find((v: Row) => v.id === valueId);
      await parts.updateValue(partId, valueId, {
        attributes: { colour: 'navy', indexes: 'steel' },
        updatedAt: value.updatedAt,
      });
      expect(
        await one(
          `SELECT sum(build_count)::int AS n FROM product_facet_sets WHERE facets @> '{"dial.colour":"navy"}'`,
        ),
      ).toEqual({ n: 8 });
      const again = (await parts.get(partId)) as Row;
      await parts.updateValue(partId, valueId, {
        attributes: { colour: 'blue', indexes: 'steel' },
        updatedAt: again.values.find((v: Row) => v.id === valueId).updatedAt,
      });
    });

    it('adds an option, and deletes only options and parts no build uses', async () => {
      const partId = await id('parts', 'code = $1', ['apex-dial']);
      const added = (await parts.createValue(partId, {
        code: 'green-steel',
        label: 'Green',
        displayName: 'Green dial',
        attributes: { colour: 'green' },
      })) as Row;
      expect(added).toMatchObject({
        key: 'apex-dial.green-steel',
        partTypeId: expect.any(Number),
        buildCount: 0,
      });
      await parts.removeValue(partId, added.id);
      const used = await id('part_values', 'part_id = $1 AND code = $2', [
        partId,
        'black-steel',
      ]);
      await expect(parts.removeValue(partId, used)).rejects.toMatchObject({
        code: 'REFERENCE_IN_USE',
        details: [{ total: 8 }],
      });
      await rejects(parts.remove(partId), 'REFERENCE_IN_USE');
      await rejects(parts.removeValue(partId + 1000, used), 'NOT_FOUND');
    });
  });

  describe('products', () => {
    it('refuses a broken engraving setup', async () => {
      await expect(
        products.create({
          code: 'bad-engraving',
          slug: 'bad-engraving',
          name: 'X',
          title: 'X',
          basePrice: '10',
          engraving: {
            surcharge: '0',
            fonts: [{ code: 'font-1', label: 'F1' }],
            locations: [
              {
                code: 'dial',
                label: 'Dial',
                maxChars: 5,
                fonts: ['font-1', 'font-9'],
                defaultFont: 'font-2',
                charset: '([',
              },
            ],
          },
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('takes a new product from draft to active, and only deletes it once archived', async () => {
      const p = (await products.create({
        code: 'nova',
        slug: 'nova',
        name: 'Nova',
        title: 'Nova',
        basePrice: '950',
      })) as Row;
      expect(p).toMatchObject({
        status: 'draft',
        basePrice: '950.00',
        variantCount: 0,
        steps: [],
      });
      await expect(products.publish(p.id)).rejects.toMatchObject({
        code: 'PRODUCT_NOT_PUBLISHABLE',
        details: [
          {
            missing: [
              'at least one step',
              'at least one active build',
              'an active default build',
            ],
          },
        ],
      });

      const [caseType, dialType] = [
        await id('part_types', 'code = $1', ['case']),
        await id('part_types', 'code = $1', ['dial']),
      ];
      const withSteps = (await products.putSteps(p.id, {
        updatedAt: p.updatedAt,
        steps: [
          {
            partTypeId: dialType,
            label: 'Dial',
            groupBy: 'colour',
            sortOrder: 1,
          },
          { partTypeId: caseType, label: 'Case', sortOrder: 2 },
        ],
      })) as Row;
      expect(withSteps.steps.map((s: Row) => s.partType)).toEqual([
        'dial',
        'case',
      ]);

      await rejects(
        variants.create(p.id, {
          sku: 'NOVA-1',
          selection: { dial: 'apex-dial.blue-steel' },
        }),
        'INCOMPLETE_VARIANT',
      );
      await rejects(
        variants.create(p.id, {
          sku: 'NOVA-1',
          selection: {
            dial: 'modus-case.matte-steel',
            case: 'modus-case.matte-steel',
          },
        }),
        'INVALID_SELECTION',
      );
      await rejects(
        variants.create(p.id, {
          sku: 'NOVA-1',
          selection: {
            dial: 'apex-dial.blue-steel',
            case: 'modus-case.matte-steel',
            strap: 'x.y',
          },
        }),
        'INVALID_SELECTION',
      );
      const v = (await variants.create(p.id, {
        sku: 'NOVA-1',
        selection: {
          case: 'modus-case.matte-steel',
          dial: 'apex-dial.blue-steel',
        },
        isDefault: true,
      })) as Row;
      expect(v).toMatchObject({
        sku: 'NOVA-1',
        status: 'active',
        isDefault: true,
        effectivePrice: '950.00',
        selection: {
          dial: 'apex-dial.blue-steel',
          case: 'modus-case.matte-steel',
        },
      });
      expect(v.combinationKey).toMatch(/^\d+:\d+\|\d+:\d+$/);

      const live = (await products.publish(p.id)) as Row;
      expect([
        live.status,
        live.variantCount,
        live.fromPrice,
        live.publishedAt,
      ]).toEqual(['active', 1, '950.00', expect.any(String)]);
      await rejects(products.remove(p.id), 'PRODUCT_ACTIVE');
      await products.archive(p.id);
      await products.remove(p.id);
      expect(
        await one('SELECT count(*)::int AS n FROM variants WHERE sku = $1', [
          'NOVA-1',
        ]),
      ).toEqual({ n: 0 });
    });

    it('guards step changes on a product with builds', async () => {
      const amatus = (await products.get(
        await id('products', 'code = $1', ['amatus']),
      )) as Row;
      const steps = amatus.steps.map((s: Row) => ({
        partTypeId: s.partTypeId,
        label: s.label,
        groupBy: s.groupBy,
        sortOrder: s.sortOrder,
      }));
      await rejects(
        products.putSteps(amatus.id, {
          updatedAt: amatus.updatedAt,
          steps: steps.slice(0, 3),
        }),
        'REFERENCE_IN_USE',
      );
      const crown = (await partTypes.create({
        code: 'crown',
        name: 'Crown',
      })) as Row;
      await rejects(
        products.putSteps(amatus.id, {
          updatedAt: amatus.updatedAt,
          steps: [
            ...steps,
            { partTypeId: crown.id, label: 'Crown', sortOrder: 9 },
          ],
        }),
        'STEP_ADD_WITH_VARIANTS',
      );
      await rejects(
        products.putSteps(amatus.id, {
          updatedAt: amatus.updatedAt,
          steps: [...steps, { ...steps[0] }],
        }),
        'VALIDATION_FAILED',
      );
      // swapping two sort orders works (the order constraint is checked at commit)
      const swapped = steps.map((s: Row) =>
        s.sortOrder === 1
          ? { ...s, sortOrder: 2 }
          : s.sortOrder === 2
            ? { ...s, sortOrder: 1 }
            : s,
      );
      const after = (await products.putSteps(amatus.id, {
        updatedAt: amatus.updatedAt,
        steps: swapped,
      })) as Row;
      expect(after.steps.map((s: Row) => s.partType)).toEqual([
        'case',
        'dial',
        'bezel',
        'strap',
      ]);
      await rejects(
        products.putSteps(amatus.id, { updatedAt: amatus.updatedAt, steps }),
        'CONCURRENT_UPDATE',
      );
      await products.putSteps(amatus.id, { updatedAt: after.updatedAt, steps });
      await partTypes.remove(crown.id);
    });

    it('updates the from price when the base price changes', async () => {
      const amatus = (await products.get(
        await id('products', 'code = $1', ['amatus']),
      )) as Row;
      const cheaper = (await products.update(amatus.id, {
        basePrice: '1700',
        updatedAt: amatus.updatedAt,
      })) as Row;
      expect([cheaper.basePrice, cheaper.fromPrice]).toEqual([
        '1700.00',
        '1700.00',
      ]);
      await products.update(amatus.id, {
        basePrice: '1800',
        updatedAt: cheaper.updatedAt,
      });
    });
  });

  describe('variants', () => {
    it('moves the default, changes selection and price, and keeps derived data right', async () => {
      const productId = await id('products', 'code = $1', ['amatus']);
      const page = await variants.list(productId, { page: 1, pageSize: 5 });
      expect([page.meta.total, (page.items[0] as Row).sku]).toEqual([
        90,
        'AMT-MS-CS-BKS-BAR',
      ]);

      const v = (await variants.get(
        await id('variants', 'sku = $1', ['AMT-MS-FS-BLS-BAR']),
      )) as Row;
      const moved = (await variants.update(v.id, {
        isDefault: true,
        price: '1650',
        updatedAt: v.updatedAt,
      })) as Row;
      expect([moved.isDefault, moved.effectivePrice]).toEqual([
        true,
        '1650.00',
      ]);
      expect(
        await one(
          `SELECT string_agg(sku, ',') AS d FROM variants WHERE is_default`,
        ),
      ).toEqual({ d: 'AMT-MS-FS-BLS-BAR' });
      expect(
        await one('SELECT from_price FROM products WHERE id = $1', [productId]),
      ).toEqual({ from_price: '1650.00' });

      // the database refuses a selection another build already has (over HTTP: 409 DUPLICATE_VALUE, see the e2e test)
      const taken = {
        ...v.selection,
        bezel: 'chamfered-bezel.chamfered-steel',
        dial: 'apex-dial.black-steel',
      };
      await expect(
        variants.update(v.id, { selection: taken, updatedAt: moved.updatedAt }),
      ).rejects.toThrow(/variants_combination_uq/);
      const reverted = (await variants.update(v.id, {
        price: null,
        updatedAt: moved.updatedAt,
      })) as Row;
      expect(reverted.effectivePrice).toBe('1800.00');
      await rejects(
        variants.update(v.id, { cardTitle: 'x', updatedAt: moved.updatedAt }),
        'CONCURRENT_UPDATE',
      );
    });

    it('deletes a build and recalculates', async () => {
      const productId = await id('products', 'code = $1', ['amatus']);
      await variants.remove(
        await id('variants', 'sku = $1', ['AMT-MG-FG-OWG-BKG']),
      );
      expect(await variants.recalculate(productId)).toEqual({
        fromPrice: '1800.00',
        variantCount: 89,
        facetSets: 15,
      });
    });

    it('bulk create is all or nothing and names every failing item', async () => {
      const productId = await id('products', 'code = $1', ['amatus']);
      const full = (dial: string) => ({
        case: 'modus-case.matte-yg-pvd',
        bezel: 'fluted-bezel.fluted-yg-pvd',
        strap: 'leather-strap.black-gold-buckle',
        dial,
      });
      // steel case with gold hardware on the steel bar bracelet: not in the matrix, so no build has it yet
      const offMatrix = (dial: string) => ({
        ...full(dial),
        case: 'modus-case.matte-steel',
        strap: 'metal-bar-bracelet.steel-polished-steel-bars',
      });
      const err = (await variants
        .bulkCreate(productId, {
          variants: [
            {
              sku: 'AMT-MG-FG-OWG-BKG',
              selection: full('apex-dial.off-white-yg-pvd'),
            }, // ok: the build deleted above
            {
              sku: 'AMT-MS-CS-BKS-BAR',
              selection: offMatrix('apex-dial.blue-yg-pvd'),
            }, // SKU exists
            { sku: 'NEW-1', selection: full('apex-dial.black-yg-pvd') }, // combination exists
            { sku: 'NEW-2', selection: full('apex-dial.off-white-yg-pvd') }, // same as item 0
            { sku: 'NEW-3', selection: { dial: 'apex-dial.blue-steel' } }, // incomplete
            {
              sku: 'NEW-4',
              selection: offMatrix('apex-dial.gold-yg-pvd'),
              isFeatured: true,
            }, // featured without rank
          ],
        })
        .catch((e: unknown) => e)) as Row;
      expect(err.code).toBe('BULK_INVALID');
      expect(
        (err.details as Row[]).map((d) => `${d.index}:${d.reason}`),
      ).toEqual([
        '1:SKU_EXISTS',
        '2:COMBINATION_EXISTS',
        '3:DUPLICATE_IN_BATCH',
        '4:MISSING_STEP',
        '4:MISSING_STEP',
        '4:MISSING_STEP',
        '5:FEATURED_WITHOUT_RANK',
      ]);
      expect(
        await one('SELECT variant_count FROM products WHERE id = $1', [
          productId,
        ]),
      ).toEqual({ variant_count: 89 });

      const ok = await variants.bulkCreate(productId, {
        variants: [
          {
            sku: 'AMT-MG-FG-OWG-BKG',
            selection: full('apex-dial.off-white-yg-pvd'),
          },
        ],
      });
      expect(ok).toEqual({
        created: 1,
        fromPrice: '1800.00',
        variantCount: 90,
        facetSets: 15,
      });
    });
  });
});
