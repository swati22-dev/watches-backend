import type { Engraving } from '../catalog.types.js';
import { checkEngravings } from './engraving.js';

const rules: Engraving = {
  surcharge: '0.00',
  fonts: [
    { code: 'font-1', label: 'Font 1' },
    { code: 'font-2', label: 'Font 2' },
  ],
  locations: [
    {
      code: 'dial',
      label: 'Dial',
      maxChars: 10,
      fonts: ['font-1', 'font-2'],
      defaultFont: 'font-1',
    },
    {
      code: 'back',
      label: 'Back',
      maxChars: 16,
      fonts: ['font-1'],
      defaultFont: 'font-1',
    },
  ],
};

describe('checkEngravings', () => {
  it('accepts valid text, trims it, fills the default font and drops empty text', () => {
    expect(
      checkEngravings(rules, [
        { location: 'dial', font: 'font-2', text: ' AMATUS ' },
        { location: 'back', text: "For J & K, '26" },
        { location: 'side', text: '   ' },
      ]),
    ).toEqual({
      accepted: [
        { location: 'dial', font: 'font-2', text: 'AMATUS' },
        { location: 'back', font: 'font-1', text: "For J & K, '26" },
      ],
      problems: [],
    });
  });

  it('reports every problem with its reason', () => {
    const { accepted, problems } = checkEngravings(rules, [
      { location: 'dial', text: 'ELEVENCHARS' },
      { location: 'back', font: 'font-2', text: 'Café' },
      { location: 'strap', text: 'X' },
      { location: 'dial', text: 'AGAIN' },
    ]);
    expect(accepted).toEqual([]);
    expect(problems.map((p) => `${p.location}:${p.reason}`)).toEqual([
      'dial:TEXT_TOO_LONG',
      'back:FONT_NOT_ALLOWED',
      'back:CHARSET',
      'strap:UNKNOWN_LOCATION',
      'dial:DUPLICATE_LOCATION',
    ]);
  });

  it('counts characters as seen, not bytes', () => {
    expect(
      checkEngravings(
        {
          ...rules,
          locations: [{ ...rules.locations[0], maxChars: 3, charset: '^.*$' }],
        },
        [{ location: 'dial', text: 'éé👍🏽' }],
      ).problems,
    ).toEqual([]);
  });

  it('refuses engraving on a watch that offers none', () => {
    expect(
      checkEngravings(null, [{ location: 'dial', text: 'A' }]).problems,
    ).toMatchObject([
      { reason: 'UNKNOWN_LOCATION', message: 'This watch cannot be engraved' },
    ]);
  });
});
