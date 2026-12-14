import { amatusBuilds, PARTS } from '../../../database/seeds/amatus.data.js';
import { configure } from './configurator.js';

/** Runs on the real Amatus matrix (90 builds). */
describe('configure', () => {
  const steps = ['dial', 'case', 'bezel', 'strap'];
  const builds = amatusBuilds();
  const order = new Map(
    steps.map((t) => [
      t,
      PARTS.filter((p) => p.partType === t).flatMap((p) =>
        p.values.map((v) => `${p.code}.${v.code}`),
      ),
    ]),
  );
  const available = (picks: Record<string, string>) =>
    Object.fromEntries(
      configure(steps, order, builds, picks).steps.map((s) => [
        s.partType,
        s.available.length,
      ]),
    );

  it('offers every option before any pick', () => {
    const s = configure(steps, order, builds, {});
    expect(s.matching).toHaveLength(90);
    expect(s.complete).toBe(false);
    expect(available({})).toEqual({ dial: 10, case: 2, bezel: 4, strap: 7 });
  });

  it('narrows the other steps after the gold case, but keeps both cases open', () => {
    const s = configure(steps, order, builds, {
      case: 'modus-case.matte-yg-pvd',
    });
    expect(s.matching).toHaveLength(20);
    expect(s.steps.find((x) => x.partType === 'case')).toEqual({
      partType: 'case',
      selected: 'modus-case.matte-yg-pvd',
      available: ['modus-case.matte-steel', 'modus-case.matte-yg-pvd'],
    });
    expect(s.steps.find((x) => x.partType === 'strap')!.available).toEqual([
      'leather-strap.brown-gold-buckle',
      'leather-strap.black-gold-buckle',
    ]);
    expect(available({ case: 'modus-case.matte-yg-pvd' })).toEqual({
      dial: 5,
      case: 2,
      bezel: 2,
      strap: 2,
    });
  });

  it('resolves the build once every step is picked', () => {
    const s = configure(steps, order, builds, {
      dial: 'apex-dial.blue-steel',
      case: 'modus-case.matte-steel',
      bezel: 'fluted-bezel.fluted-steel',
      strap: 'metal-bar-bracelet.steel-polished-steel-bars',
    });
    expect([s.complete, s.matching.length, s.variant?.sku]).toEqual([
      true,
      1,
      'AMT-MS-FS-BLS-BAR',
    ]);
  });

  it('returns no build for a combination that does not exist', () => {
    const s = configure(steps, order, builds, {
      dial: 'apex-dial.blue-yg-pvd',
      case: 'modus-case.matte-yg-pvd',
      bezel: 'fluted-bezel.fluted-yg-pvd',
      strap: 'metal-bar-bracelet.steel-polished-steel-bars',
    });
    expect([s.complete, s.matching.length, s.variant]).toEqual([true, 0, null]);
    // the strap step still shows what would work with the other three picks
    expect(s.steps.find((x) => x.partType === 'strap')!.available).toEqual([
      'leather-strap.brown-gold-buckle',
      'leather-strap.black-gold-buckle',
    ]);
  });
});
