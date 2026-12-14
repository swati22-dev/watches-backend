/**
 * Amatus sample catalogue from the baseline schema artifact (Configuration_Matrix.xlsx): 4 part types, 7 part families,
 * 23 options and the matrix rules that give 90 builds. Steel and gold never mix on the hardware.
 */
export const PART_TYPES = [
  { code: 'case', name: 'Case', sortOrder: 1 },
  { code: 'bezel', name: 'Bezel', sortOrder: 2 },
  { code: 'dial', name: 'Dial', sortOrder: 3 },
  { code: 'strap', name: 'Strap', sortOrder: 4 },
] as const;

type Value = {
  code: string;
  label: string;
  displayName: string;
  attributes: Record<string, string>;
  description?: string;
};

const DIAL_COLOURS = [
  ['black', 'Black'],
  ['gold', 'Gold'],
  ['steel', 'Steel'],
  ['blue', 'Blue'],
  ['off-white', 'Off white'],
] as const;
const dials: Value[] = DIAL_COLOURS.flatMap(([c, name]) => [
  {
    code: `${c}-steel`,
    label: `${name} dial, steel indexes`,
    displayName: `${name} dial steel single`,
    attributes: { colour: c, indexes: 'steel' },
  },
  {
    code: `${c}-yg-pvd`,
    label: `${name} dial, YG PVD indexes`,
    displayName: `${name} dial gold single`,
    attributes: { colour: c, indexes: 'yg-pvd' },
  },
]);

export const PARTS: {
  partType: string;
  code: string;
  name: string;
  values: Value[];
}[] = [
  {
    partType: 'case',
    code: 'modus-case',
    name: 'Modus Case',
    values: [
      {
        code: 'matte-steel',
        label: 'Matte steel',
        displayName: 'Steel matt',
        attributes: { metal: 'steel', finish: 'matte' },
        description:
          'Steel Matte Modus Case (polished steel crown, matte plaquette with polished rivets and steel case back)',
      },
      {
        code: 'matte-yg-pvd',
        label: 'Matte yellow gold PVD',
        displayName: 'Gold matt',
        attributes: { metal: 'yg-pvd', finish: 'matte' },
        description:
          'YG PVD Matte Modus Case (polished YG PVD crown, matte YG PVD plaquette with polished steel rivets and YG PVD case back)',
      },
    ],
  },
  {
    partType: 'bezel',
    code: 'chamfered-bezel',
    name: 'Chamfered Bezel',
    values: [
      {
        code: 'chamfered-steel',
        label: 'Chamfered steel',
        displayName: 'Steel',
        attributes: { metal: 'steel', pattern: 'chamfered' },
      },
      {
        code: 'chamfered-yg-pvd',
        label: 'Chamfered YG PVD',
        displayName: 'Gold',
        attributes: { metal: 'yg-pvd', pattern: 'chamfered' },
      },
    ],
  },
  {
    partType: 'bezel',
    code: 'fluted-bezel',
    name: 'Fluted Bezel',
    values: [
      {
        code: 'fluted-steel',
        label: 'Fluted steel',
        displayName: 'Fluted steel',
        attributes: { metal: 'steel', pattern: 'fluted' },
      },
      {
        code: 'fluted-yg-pvd',
        label: 'Fluted YG PVD',
        displayName: 'Fluted gold',
        attributes: { metal: 'yg-pvd', pattern: 'fluted' },
      },
    ],
  },
  { partType: 'dial', code: 'apex-dial', name: 'Apex Dial', values: dials },
  {
    partType: 'strap',
    code: 'metal-bar-bracelet',
    name: 'Metal Bar Bracelet',
    values: [
      {
        code: 'steel-polished-steel-bars',
        label: 'Steel, polished steel inner bars',
        displayName: 'Metal bar',
        attributes: { material: 'steel', hardware_metal: 'steel' },
      },
    ],
  },
  {
    partType: 'strap',
    code: 'metal-rivet-bracelet',
    name: 'Metal Rivet Bracelet',
    values: [
      {
        code: 'steel-polished-rivets',
        label: 'Steel, polished inner rivets',
        displayName: 'Rivet steel',
        attributes: { material: 'steel', hardware_metal: 'steel' },
      },
      {
        code: 'steel-polished-yg-rivets',
        label: 'Steel, polished YG inner rivets',
        displayName: 'Rivet gold',
        attributes: { material: 'steel', hardware_metal: 'yg-pvd' },
      },
    ],
  },
  {
    partType: 'strap',
    code: 'leather-strap',
    name: 'Leather Strap',
    values: [
      {
        code: 'brown-steel-buckle',
        label: 'Brown leather, steel buckle',
        displayName: 'Brown',
        attributes: {
          colour: 'brown',
          material: 'leather',
          hardware_metal: 'steel',
        },
      },
      {
        code: 'brown-gold-buckle',
        label: 'Brown leather, gold buckle',
        displayName: 'Brown',
        attributes: {
          colour: 'brown',
          material: 'leather',
          hardware_metal: 'yg-pvd',
        },
      },
      {
        code: 'black-steel-buckle',
        label: 'Black leather, steel buckle',
        displayName: 'Black',
        attributes: {
          colour: 'black',
          material: 'leather',
          hardware_metal: 'steel',
        },
      },
      {
        code: 'black-gold-buckle',
        label: 'Black leather, gold buckle',
        displayName: 'Black',
        attributes: {
          colour: 'black',
          material: 'leather',
          hardware_metal: 'yg-pvd',
        },
      },
    ],
  },
];

/** Option key `<part code>.<value code>` → short SKU segment. */
const SKU = {
  case: { 'modus-case.matte-steel': 'MS', 'modus-case.matte-yg-pvd': 'MG' },
  bezel: {
    'chamfered-bezel.chamfered-steel': 'CS',
    'fluted-bezel.fluted-steel': 'FS',
    'chamfered-bezel.chamfered-yg-pvd': 'CG',
    'fluted-bezel.fluted-yg-pvd': 'FG',
  },
  strap: {
    'metal-bar-bracelet.steel-polished-steel-bars': 'BAR',
    'metal-rivet-bracelet.steel-polished-rivets': 'RVS',
    'metal-rivet-bracelet.steel-polished-yg-rivets': 'RVG',
    'leather-strap.brown-steel-buckle': 'BRS',
    'leather-strap.brown-gold-buckle': 'BRG',
    'leather-strap.black-steel-buckle': 'BKS',
    'leather-strap.black-gold-buckle': 'BKG',
  },
} as Record<string, Record<string, string>>;
const COLOUR_SKU: Record<string, string> = {
  black: 'BK',
  gold: 'GD',
  steel: 'ST',
  blue: 'BL',
  'off-white': 'OW',
};

/** The matrix: case → allowed bezels, dial index metal and straps. 40 + 30 + 20 = 90 builds. */
const RULES = [
  {
    sheet: 'Visual - steel case',
    case: 'modus-case.matte-steel',
    bezels: ['chamfered-bezel.chamfered-steel', 'fluted-bezel.fluted-steel'],
    indexes: 'steel',
    straps: [
      'metal-bar-bracelet.steel-polished-steel-bars',
      'metal-rivet-bracelet.steel-polished-rivets',
      'leather-strap.brown-steel-buckle',
      'leather-strap.black-steel-buckle',
    ],
  },
  {
    sheet: 'Visual - steel case',
    case: 'modus-case.matte-steel',
    bezels: ['chamfered-bezel.chamfered-yg-pvd', 'fluted-bezel.fluted-yg-pvd'],
    indexes: 'yg-pvd',
    straps: [
      'metal-rivet-bracelet.steel-polished-yg-rivets',
      'leather-strap.brown-gold-buckle',
      'leather-strap.black-gold-buckle',
    ],
  },
  {
    sheet: 'Visual - gold case',
    case: 'modus-case.matte-yg-pvd',
    bezels: ['chamfered-bezel.chamfered-yg-pvd', 'fluted-bezel.fluted-yg-pvd'],
    indexes: 'yg-pvd',
    straps: [
      'leather-strap.brown-gold-buckle',
      'leather-strap.black-gold-buckle',
    ],
  },
];

export interface Build {
  sku: string;
  /** part type code → option key */
  selection: Record<string, string>;
  isDefault: boolean;
  sheet: string;
}

export function amatusBuilds(): Build[] {
  const builds: Build[] = [];
  for (const r of RULES)
    for (const bezel of r.bezels)
      for (const [colour] of DIAL_COLOURS)
        for (const strap of r.straps) {
          const dial = `apex-dial.${colour}-${r.indexes}`;
          const sku = [
            'AMT',
            SKU.case[r.case],
            SKU.bezel[bezel],
            `${COLOUR_SKU[colour]}${r.indexes === 'steel' ? 'S' : 'G'}`,
            SKU.strap[strap],
          ].join('-');
          builds.push({
            sku,
            selection: { case: r.case, bezel, dial, strap },
            isDefault: builds.length === 0,
            sheet: r.sheet,
          });
        }
  return builds;
}

export const AMATUS = {
  code: 'amatus',
  slug: 'amatus',
  name: 'Amatus',
  title: 'Amatus',
  basePrice: '1800.00',
  currency: 'GBP',
  plpSortRank: 1,
  leadTimeWeeks: 4,
  engravedLeadTimeWeeks: 6,
  seo: {
    metaTitle: 'Amatus watch: configure your own',
    metaDescription:
      'Choose the dial, case, bezel and strap of your Amatus watch, and add an engraving.',
    canonicalUrl: '/watches/amatus',
    ogImage: null,
    keywords: ['amatus', 'custom watch', 'watch configurator'],
  },
  details: {
    shortDescription: null,
    description: null,
    specs: { movement: null, diameterMm: null, waterResistance: null },
    markets: ['GB'],
    warranty: null,
    delivery: null,
  },
  media: {
    plpCard: null,
    gallery: [],
    lifestyle: [],
    renderPattern: '/renders/amatus/{sku}/{view}.webp',
  },
  plp: {
    badge: null,
    cardSpecs: ['Dial', 'Strap', 'Case', 'Movement'],
    showFromPrice: true,
  },
  engraving: {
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
      {
        code: 'side',
        label: 'Side (plaque)',
        maxChars: 20,
        fonts: ['font-1'],
        defaultFont: 'font-1',
      },
    ],
  },
  steps: [
    { partType: 'dial', label: 'Dial', groupBy: 'colour', sortOrder: 1 },
    { partType: 'case', label: 'Case', groupBy: null, sortOrder: 2 },
    { partType: 'bezel', label: 'Bezel', groupBy: null, sortOrder: 3 },
    {
      partType: 'strap',
      label: 'Bracelet / strap & clasp',
      groupBy: null,
      sortOrder: 4,
    },
  ],
} as const;
