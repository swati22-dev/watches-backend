import fs from 'node:fs';
const [, , sqlPath, outPath] = process.argv;
const ddl = fs.readFileSync(sqlPath, 'utf8');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ───────── classes ─────────
// attr: [name, type, flags]  flags: pk fk uq d(derived) o(optional) j(jsonb) g(GIN)
const TS = [['created_at', 'timestamptz'], ['updated_at', 'timestamptz']];
const C = {
  products: { x: 40, y: 30, st: '«table»', attrs: [
    ['id', 'integer', 'pk'], ['code', 'text', 'uq'], ['slug', 'text', 'uq'], ['name', 'text'], ['title', 'text'],
    ['status', 'product_status = draft'], ['base_price', 'numeric(10,2)'], ['currency', "char(3) = 'GBP'"],
    ['from_price', 'numeric(10,2)', 'd o'], ['variant_count', 'integer = 0', 'd'], ['plp_sort_rank', 'integer = 0'],
    ['lead_time_weeks', 'smallint = 4'], ['engraved_lead_time_weeks', 'smallint = 6'],
    ['seo', 'jsonb', 'j'], ['details', 'jsonb', 'j'], ['media', 'jsonb', 'j'], ['plp', 'jsonb', 'j'], ['engraving', 'jsonb', 'j o'],
    ['published_at', 'timestamptz', 'o'], ...TS],
    foot: ['CK base_price ≥ 0, from_price ≥ 0', 'CK engraved_lead ≥ lead_time'] },
  variants: { x: 570, y: 30, st: '«table»', attrs: [
    ['id', 'integer', 'pk'], ['product_id', 'integer', 'fk'], ['sku', 'text', 'uq'], ['combination_key', 'text'],
    ['status', 'variant_status = active'], ['price', 'numeric(10,2)', 'o'], ['is_default', 'boolean = false'],
    ['is_featured', 'boolean = false'], ['plp_rank', 'integer', 'o'], ['card_title', 'text', 'o'],
    ['media', 'jsonb', 'j'], ['source', 'jsonb', 'j o'], ...TS],
    foot: ['UQ (product_id, combination_key)', 'UQ (product_id) WHERE is_default', 'CK is_featured → plp_rank set'] },
  parts: { x: 1100, y: 30, st: '«table»', attrs: [
    ['id', 'integer', 'pk'], ['part_type_id', 'integer', 'fk'], ['code', 'text', 'uq'], ['name', 'text'],
    ['description', 'text', 'o'], ['sort_order', 'smallint = 0'], ['is_active', 'boolean = true'], ...TS],
    foot: ['UQ (id, part_type_id)'] },
  product_steps: { x: 40, y: 600, st: '«table»', attrs: [
    ['product_id', 'integer', 'pk fk'], ['part_type_id', 'integer', 'pk fk'], ['label', 'text'],
    ['group_by', 'text', 'o'], ['sort_order', 'smallint']],
    foot: ['UQ (product_id, sort_order) deferred'] },
  variant_parts: { x: 570, y: 600, st: '«table»', attrs: [
    ['variant_id', 'integer', 'pk fk'], ['product_id', 'integer', 'fk'], ['part_type_id', 'integer', 'pk fk'], ['part_value_id', 'integer', 'fk']],
    foot: ['FK (variant_id, product_id) → variants', 'FK (product_id, part_type_id) → steps', 'FK (part_value_id, part_type_id) → values'] },
  part_values: { x: 1100, y: 600, st: '«table»', attrs: [
    ['id', 'integer', 'pk'], ['part_id', 'integer', 'fk'], ['part_type_id', 'integer', 'fk'], ['code', 'text'],
    ['label', 'text'], ['display_name', 'text'], ['description', 'text', 'o'], ['attributes', 'jsonb', 'j g'],
    ['swatch_url', 'text', 'o'], ['sort_order', 'smallint = 0'], ['is_active', 'boolean = true'], ...TS],
    foot: ['UQ (part_id, code)', 'UQ (id, part_type_id)'] },
  part_types: { x: 570, y: 1010, st: '«table»', attrs: [
    ['id', 'integer identity', 'pk'], ['code', 'text', 'uq'], ['name', 'text'], ['sort_order', 'smallint = 0'], ...TS] },
  product_status: { x: 1100, y: 1010, st: '«enumeration»', lits: ['draft', 'active', 'archived'] },
  variant_status: { x: 1100, y: 1150, st: '«enumeration»', lits: ['active', 'inactive'] },
};
const BW = 340, HD = 46, LH = 18;
for (const [k, c] of Object.entries(C)) {
  const n = c.attrs ? c.attrs.length : c.lits.length;
  c.k = k; c.w = BW;
  c.h = HD + 14 + n * LH + (c.foot ? 12 + c.foot.length * 16 : 0);
  c.row = i => c.y + HD + 18 + i * LH - 4; // vertical centre of attribute row i
}
const tag = f => {
  const t = []; if (f.includes('pk')) t.push('PK'); if (f.includes('fk')) t.push('FK'); if (f.includes('uq')) t.push('UQ'); if (f.includes('g')) t.push('GIN');
  return t.length ? ` {${t.join(', ')}}` : '';
};
function box(c) {
  const isT = c.st.startsWith('«table»');
  let s = `<g class="cl"><rect class="bx${isT ? ' tb' : ' en'}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}"/>`;
  s += `<rect class="hd ${isT ? 'table' : 'enum'}" x="${c.x}" y="${c.y}" width="${c.w}" height="${HD}"/>`;
  s += `<text class="st${isT ? ' sti' : ''}" x="${c.x + c.w / 2}" y="${c.y + 17}" text-anchor="middle">${esc(c.st)}</text>`;
  s += `<text class="nm${isT ? ' nmt' : ''}" x="${c.x + c.w / 2}" y="${c.y + 36}" text-anchor="middle">${esc(c.k)}</text>`;
  s += `<line class="sep" x1="${c.x}" y1="${c.y + HD}" x2="${c.x + c.w}" y2="${c.y + HD}"/>`;
  const items = c.attrs || c.lits.map(l => [l]);
  items.forEach((a, i) => {
    const [n, t, f = ''] = a; const y = c.y + HD + 18 + i * LH;
    const cls = /pk|fk|uq/.test(f) ? 'at key' : f.includes('j') ? 'at j' : 'at';
    const txt = c.lits ? n : `+ ${f.includes('d') ? '/' : ''}${n} : ${t}${f.includes('o') ? ' [0..1]' : ''}${tag(f)}`;
    s += `<text class="${cls}" x="${c.x + 12}" y="${y}">${esc(txt)}</text>`;
  });
  if (c.foot) {
    const fy = c.y + HD + 14 + items.length * LH;
    s += `<line class="sep" x1="${c.x}" y1="${fy}" x2="${c.x + c.w}" y2="${fy}"/>`;
    c.foot.forEach((t, i) => { s += `<text class="cn" x="${c.x + 12}" y="${fy + 18 + i * 16}">{${esc(t)}}</text>`; });
  }
  return s + '</g>';
}
const R = c => c.x + c.w, B = c => c.y + c.h, MX = c => c.x + c.w / 2;
const { products: P, variants: V, parts: PA, product_steps: S, variant_parts: VP, part_values: PV, part_types: PT } = C;

// edges: path, comp (diamond at start), mults [[x,y,text,anchor]], labels [[x,y,lines,anchor]]
const ga = (a, b) => (R(a) + b.x) / 2;
const E = [
  { d: `M${R(P)} ${P.row(0)} H${ga(P, V)} V${V.row(1)} H${V.x}`, comp: 1,
    m: [[R(P) + 22, P.row(0) - 6, '1', 'start'], [V.x - 6, V.row(1) - 6, '0..*', 'end']],
    l: [[ga(P, V), 140, ['product_id', 'on delete cascade'], 'middle']] },
  { d: `M${MX(P)} ${B(P)} V${S.y}`, comp: 1,
    m: [[MX(P) + 8, B(P) + 30, '1', 'start'], [MX(P) + 8, S.y - 6, '1..*', 'start']],
    l: [[MX(P) + 40, (B(P) + S.y) / 2 + 6, ['product_id · cascade'], 'start']] },
  { d: `M${MX(V)} ${B(V)} V${VP.y}`, comp: 1,
    m: [[MX(V) + 8, B(V) + 30, '1', 'start'], [MX(V) + 8, VP.y - 6, '1..* (one per step)', 'start']],
    l: [[MX(V) + 8, (B(V) + VP.y) / 2 + 10, ['(variant_id, product_id)', 'on delete cascade'], 'start']] },
  { d: `M${R(S)} ${VP.row(1) + 9} H${VP.x}`,
    m: [[R(S) + 6, VP.row(1) + 3, '1', 'start'], [VP.x - 6, VP.row(1) + 3, '0..*', 'end']],
    l: [[ga(S, VP), VP.row(1) + 30, ['(product_id,', 'part_type_id)', 'deferred'], 'middle']] },
  { d: `M${R(VP)} ${VP.row(3)} H${PV.x}`, open: 1,
    m: [[PV.x - 6, VP.row(3) - 6, '1', 'end'], [R(VP) + 36, VP.row(3) - 6, '0..*', 'start']],
    l: [[ga(VP, PV), VP.row(3) + 22, ['(part_value_id,', 'part_type_id)', 'restrict'], 'middle']] },
  { d: `M${MX(PA)} ${B(PA)} V${PV.y}`, comp: 1,
    m: [[MX(PA) + 8, B(PA) + 30, '1', 'start'], [MX(PA) + 8, PV.y - 6, '1..*', 'start']],
    l: [[MX(PA) + 8, (B(PA) + PV.y) / 2 + 10, ['(part_id, part_type_id)', 'on delete cascade'], 'start']] },
  { d: `M${MX(S)} ${B(S)} V${PT.row(0)} H${PT.x}`, open: 1,
    m: [[PT.x - 6, PT.row(0) - 6, '1', 'end'], [MX(S) + 8, B(S) + 18, '0..*', 'start']],
    l: [[MX(S) + 10, PT.row(0) - 8, ['part_type_id'], 'start']] },
  { d: `M${PA.x} ${PA.row(1)} H${R(VP) + 20} V${PT.row(0)} H${R(PT)}`, open: 1,
    m: [[R(PT) + 6, PT.row(0) - 6, '1', 'start'], [PA.x - 6, PA.row(1) - 6, '0..*', 'end']],
    l: [[R(VP) + 28, 470, ['part_type_id'], 'start']] },
];
let edges = '', labels = '';
for (const e of E) {
  edges += `<path class="ln" d="${e.d}"${e.comp ? ' marker-start="url(#dia)"' : ''}${e.open ? ' marker-end="url(#open)"' : ''}/>`;
  for (const [x, y, t, a] of e.m) labels += `<text class="ml" x="${x}" y="${y}" text-anchor="${a}">${esc(t)}</text>`;
  for (const [x, y, lines, a] of e.l) lines.forEach((t, i) => { labels += `<text class="rl" x="${x}" y="${y + i * 15}" text-anchor="${a}">${esc(t)}</text>`; });
}
const W = 1480, H = Math.max(...Object.values(C).map(B)) + 30;
const svg = `<svg id="uml" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="UML class diagram: products own variants and product_steps; variant_parts holds one part value per configurator step for each variant, checked by three composite foreign keys to variants, product_steps and part_values; parts own part_values; part_types is referenced by parts and product_steps.">
<defs><marker id="dia" viewBox="0 0 16 10" refX="1" refY="5" markerWidth="16" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 5L8 1L15 5L8 9z" class="mk"/></marker>
<marker id="open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L9 5L1 9" class="mko"/></marker></defs>
<g>${edges}</g>${Object.values(C).map(box).join('')}<g>${labels}</g></svg>`;

// ───────── amendments since approval (own small diagram; the approved one above is unchanged) ─────────
const A = {
  products: { x: 20, y: 20, st: '«table» approved', attrs: [['id', 'integer', 'pk'], ['…', 'see above']] },
  variants: { x: 440, y: 20, st: '«table» approved', attrs: [['id', 'integer', 'pk'], ['…', 'see above']] },
  product_facet_sets: { x: 20, y: 230, st: '«table» A1 · derived', attrs: [
    ['product_id', 'integer', 'pk fk'], ['facets', 'jsonb', 'pk j g'], ['build_count', 'integer']],
    foot: ['CK build_count > 0', 'CK facets is an object'] },
  designs: { x: 440, y: 230, st: '«table» A2', attrs: [
    ['id', 'integer', 'pk'], ['code', 'text', 'uq'], ['variant_id', 'integer', 'fk'], ['engravings', 'jsonb', 'j'], ['created_at', 'timestamptz']],
    foot: ['CK code: 8 of A–Z 2–9 without O, I', 'CK engravings is an array'] },
};
for (const [k, c] of Object.entries(A)) {
  c.k = k; c.w = BW;
  c.h = HD + 14 + c.attrs.length * LH + (c.foot ? 12 + c.foot.length * 16 : 0);
}
const AE = [
  [A.products, A.product_facet_sets, ['product_id', 'on delete cascade'], '0..*'],
  [A.variants, A.designs, ['variant_id', 'on delete cascade'], '0..*'],
];
let aEdges = '', aLabels = '';
for (const [o, c, lines, m] of AE) {
  aEdges += `<path class="ln" d="M${MX(o)} ${B(o)} V${c.y}" marker-start="url(#dia2)"/>`;
  aLabels += `<text class="ml" x="${MX(o) + 8}" y="${B(o) + 30}">1</text><text class="ml" x="${MX(o) + 8}" y="${c.y - 6}">${m}</text>`;
  lines.forEach((t, i) => { aLabels += `<text class="rl" x="${MX(o) + 40}" y="${(B(o) + c.y) / 2 + i * 15}">${esc(t)}</text>`; });
}
const AW = 800, AH = Math.max(...Object.values(A).map(B)) + 20;
const svgA = `<svg id="uml2" class="uml" viewBox="0 0 ${AW} ${AH}" width="${AW}" height="${AH}" role="img" aria-label="Amendments: product_facet_sets belongs to products and designs belongs to variants, each deleted with its owner.">
<defs><marker id="dia2" viewBox="0 0 16 10" refX="1" refY="5" markerWidth="16" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 5L8 1L15 5L8 9z" class="mk"/></marker></defs>
<g>${aEdges}</g>${Object.values(A).map(box).join('')}<g>${aLabels}</g></svg>`;

const amend = [
  ['A1', '<code>product_facet_sets</code>', 'Phase 3 · ADR-014', 'Approved with Phase 3 (14 Dec 2026)',
   'One row per distinct combination of filter values among a product\'s active builds (about 13 per product, not 360 <code>variant_parts</code> rows). Listing filters and their counts read it: 236 → 38 ms and 1,160 → 52–107 ms at 1,000 products. Derived: only <code>refreshDerived</code> writes it, in the same transaction as the build change.'],
  ['A2', '<code>designs</code>', 'Phase 5 · ADR-019', 'Built 15 Dec 2026 · awaiting approval with Phase 5',
   'Saved designs: the storefront\'s share links <code>/watches/&lt;slug&gt;/d/&lt;code&gt;</code>, one build plus its engravings, found by an 8-character public code. Written once by S8, read by S9. Engravings are stored as the S7 rules accepted them. Deleting a build deletes its designs; an inactive build keeps them, shown as unavailable. Open point: how long engraving text is kept.'],
];
const amendHtml = amend.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('');

// ───────── jsonb shapes ─────────
const shapes = [
  ['Seo', 'products.seo', ['meta_title : text', 'meta_description : text', 'canonical_url : text', 'og_image : url [0..1]', 'keywords : text[*]'], 'slug moved to its own column'],
  ['ProductDetails', 'products.details', ['short_description : text', 'description : text', 'specs : Specs', 'markets : text[*] = ["GB"]', 'warranty : text [0..1]', 'delivery : text [0..1]'], null],
  ['Specs', 'details.specs', ['movement : text', 'diameter_mm : number', 'water_resistance : text', '… : text (open map)'], 'Technical specifications drawer; values still to supply'],
  ['ProductMedia', 'products.media', ['plp_card : url', 'gallery : url[*]', 'lifestyle : url[*]', 'render_pattern : text'], 'e.g. /renders/amatus/{sku}/{view}.webp'],
  ['ProductPlp', 'products.plp', ['badge : text [0..1]', 'card_specs : text[*]', 'show_from_price : boolean'], 'sort_rank moved to plp_sort_rank column'],
  ['Engraving', 'products.engraving', ['surcharge : numeric = 0', 'fonts : EngravingFont[1..*]', 'locations : EngravingLocation[1..*]'], 'null when a product has no engraving'],
  ['EngravingFont', 'engraving.fonts[]', ['code : text', 'label : text'], null],
  ['EngravingLocation', 'engraving.locations[]', ['code : text', 'label : text', 'max_chars : int', 'fonts : text[1..*]', 'default_font : text', 'charset : regex [0..1]'], 'dial 10 · back 16 · side 20'],
  ['DesignEngraving', 'designs.engravings[] · A2', ['location : text', 'font : text', 'text : text'], 'what the S7 rules accepted: trimmed, default font filled in'],
  ['VariantMedia', 'variants.media', ['front : url', 'side : url', 'back : url', 'thumbnail : url [0..1]'], 'the three views that change with each build'],
  ['MatrixSource', 'variants.source', ['sheet : text', 'column : text'], 'where the build sits in Configuration_Matrix.xlsx'],
  ['ValueAttributes', 'part_values.attributes', ['colour : text [0..1]', 'indexes : text [0..1]', 'metal : text [0..1]', 'finish | pattern : text [0..1]', 'material : text [0..1]', 'hardware_metal : text [0..1]'], 'GIN-indexed; drives PLP filters and group_by'],
];
const shapeHtml = shapes.map(([n, col, at, note]) => `<div class="js"><div class="jh"><small>«jsonb» ${esc(col)}</small><b>${esc(n)}</b></div><ul>${at.map(a => `<li>+ ${esc(a)}</li>`).join('')}</ul>${note ? `<p>${esc(note)}</p>` : ''}</div>`).join('');

// ───────── decisions ─────────
const dec = [
  ['Options of a part family', '<code>parts.values</code> jsonb array', '<code>part_values</code> table', 'Gives variants a real foreign key target; each option is GIN-indexed for listing filters; renaming a label touches one row.', 'One more table (23 rows today).'],
  ['What a variant is made of', '<code>variants.parts</code> jsonb, checked by trigger', '<code>variant_parts</code> with 3 composite FKs', 'The database itself refuses a dial in the bezel slot, a step the product does not offer, and deleting an option that builds use. All tested.', '4 rows per variant (360k at 1,000 products) and one join on read.'],
  ['Configurator steps', '<code>products.configurator.steps</code> jsonb', '<code>product_steps</code> table', 'Scopes which part types a product\'s variants may use (FK target) and keeps step order unique.', 'Small table, replaced as a set on edit.'],
  ['Part type', 'free text (<code>Case</code>, <code>Dial</code>)', '<code>part_types</code> lookup, integer id', 'Foreign keys instead of string matching; a new type (Clasp) is one insert.', 'A join to show the code.'],
  ['Slug', '<code>seo-&gt;&gt;\'slug\'</code>', '<code>products.slug</code> column, unique', 'It is the PDP lookup key: plain btree, format check, no expression index.', 'None.'],
  ['Status', 'text', 'enums <code>product_status</code>, <code>variant_status</code>', 'Typos become errors.', 'Adding a state is a migration.'],
  ['Choices left, resolve build', 'SQL functions <code>pdp_available_options</code>, <code>pdp_resolve_variant</code>', 'NestJS service + indexed <code>combination_key</code> lookup', 'Unit-testable TypeScript, stays inside TypeORM; a product\'s 90 builds load in under 8 ms.', 'Raw-SQL clients do not get the logic.'],
  ['"From" price on the listing', '<code>plp_products</code> view aggregate', '<code>from_price</code>, <code>variant_count</code> columns', 'Sort and filter by price straight off an index at 1,000 products.', 'Recomputed in the same transaction as every variant or base-price write; one service method owns it.'],
  ['combination_key', 'part and value codes', '<code>part_type_id:part_value_id</code> pairs, sorted', 'Stays valid when codes or labels change; unique per product.', 'Opaque; the SKU is the readable name.'],
  ['Triggers', '<code>{filled}</code> labels, reference checks', 'none', 'Constraints do the checking; <code>updated_at</code> comes from TypeORM.', '"One value for every step" is checked by the service, not the database.'],
];
const decHtml = dec.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('');

const kept = ['Three-table idea: product → variants → parts, with variants materialised from the matrix (90 builds, each with SKU and renders).',
  'Parts are shared across products. A product\'s options are the values its variants use, so no product_parts table.',
  'jsonb for content read whole and never joined: seo, details, media, plp, engraving, variant media and source. Shapes are validated by DTOs on write; the database checks each is an object.',
  'Price on the product with an optional per-variant override; GBP with a currency column.'];

const checks = [
  ['A dial value in the bezel slot', 'variant_parts_value_fk'],
  ['A second dial on the same variant', 'variant_parts primary key'],
  ['A part type the product does not offer (Clasp)', 'variant_parts_step_fk'],
  ['Removing a step that variants still use', 'variant_parts_step_fk (deferred)'],
  ['Deleting an option that builds use', 'variant_parts_value_fk'],
  ['Two default variants on one product', 'variants_one_default_uq'],
  ['The same combination twice', 'variants_combination_uq'],
  ['Featured on the listing without a rank', 'variants_featured_ck'],
];
const chkHtml = checks.map(([a, b]) => `<tr><td>${esc(a)}</td><td><code>${esc(b)}</code></td></tr>`).join('');

const Q = [
  ['PLP: filtered list', `-- Active products, blue dial, £1,500–£1,900, by rank. 24 per page.
SELECT p.code, p.slug, p.title, p.from_price, p.currency, p.variant_count, p.media, p.plp
  FROM products p
 WHERE p.status = 'active'
   AND p.from_price BETWEEN $1 AND $2
   AND EXISTS (SELECT 1
                 FROM variant_parts vp
                 JOIN part_values pv ON pv.id = vp.part_value_id
                 JOIN variants v     ON v.id  = vp.variant_id AND v.status = 'active'
                WHERE vp.product_id  = p.id
                  AND vp.part_type_id = $3                      -- dial
                  AND pv.attributes @> '{"colour":"blue"}')
 ORDER BY p.plp_sort_rank, p.id
 LIMIT 24 OFFSET 0;
-- Plan: products_plp_rank_idx → semi-join on variant_parts_product_idx. 6–9 ms at 1,000 products (latest run).`],
  ['PLP: featured builds', `-- Extra cards such as AB376: featured variants, by rank
SELECT v.sku, coalesce(v.card_title, p.title) AS title,
       coalesce(v.price, p.base_price) AS price, v.media, p.slug
  FROM variants v
  JOIN products p ON p.id = v.product_id AND p.status = 'active'
 WHERE v.is_featured AND v.status = 'active'
 ORDER BY v.plp_rank, v.id;                                 -- variants_featured_idx`],
  ['PDP: page shell', `-- 1. Product by slug
SELECT * FROM products WHERE slug = $1 AND status = 'active';

-- 2. Its steps, in order
SELECT ps.label, ps.group_by, ps.sort_order, pt.code AS part_type
  FROM product_steps ps JOIN part_types pt ON pt.id = ps.part_type_id
 WHERE ps.product_id = $1 ORDER BY ps.sort_order;

-- 3. Only the options its active variants use (not every part in the catalogue)
SELECT DISTINCT pv.*, pa.code AS part_code, pa.name AS part_name
  FROM variant_parts vp
  JOIN variants v     ON v.id = vp.variant_id AND v.status = 'active'
  JOIN part_values pv ON pv.id = vp.part_value_id
  JOIN parts pa       ON pa.id = pv.part_id
 WHERE vp.product_id = $1;`],
  ['PDP: choices left', `-- The service loads the product's builds once (90 rows, under 8 ms)…
SELECT v.id, v.sku, coalesce(v.price, p.base_price) AS price, v.media,
       jsonb_object_agg(vp.part_type_id, vp.part_value_id) AS picks
  FROM variants v
  JOIN products p       ON p.id = v.product_id
  JOIN variant_parts vp ON vp.variant_id = v.id
 WHERE v.product_id = $1 AND v.status = 'active'
 GROUP BY v.id, p.base_price;

-- …then, for each step, keeps the values of builds that match every pick in the OTHER steps.
-- Tested: after "Matte yellow gold PVD case" →
--   bezel  chamfered-yg-pvd, fluted-yg-pvd
--   dial   5 colours with yg-pvd indexes
--   strap  brown-gold-buckle, black-gold-buckle`],
  ['PDP: resolve build', `-- Full selection → key built by the service → one indexed lookup
-- key = sorted "part_type_id:part_value_id" pairs joined by "|"
SELECT v.sku, coalesce(v.price, p.base_price) AS price, v.media
  FROM variants v JOIN products p ON p.id = v.product_id
 WHERE v.product_id = $1 AND v.combination_key = $2 AND v.status = 'active';
-- Tested: matte steel · fluted steel · blue/steel · metal bar → AMT-MS-FS-BLS-BAR, 1800.00`],
  ['Write: from price', `-- Runs in the same transaction as any variant insert/update/delete or base_price change
UPDATE products p
   SET from_price = s.min_price, variant_count = s.n
  FROM (SELECT min(coalesce(v.price, pp.base_price)) AS min_price, count(*) AS n
          FROM variants v JOIN products pp ON pp.id = v.product_id
         WHERE v.product_id = $1 AND v.status = 'active') s
 WHERE p.id = $1;`],
];

const assume = [
  ['Price', '£1,800 base price (microsite figure); a variant may override it. No per-option prices. Engraving has a <code>surcharge</code>, 0 for now.'],
  ['Listing filters', 'Dial colour, case metal, strap material and price range; sort by rank, price or newest. All indexed.'],
  ['AB376, AB465, AB792, AB638', 'Featured variants of Amatus with their own card title and rank, not separate products.'],
  ['Matrix import', 'A seed script loads Amatus for the MVP; an import from Configuration_Matrix.xlsx comes later.'],
  ['Search, "You\'ll also love"', 'Deferred; no tables yet.'],
  ['Engraving characters', 'Each location may carry a <code>charset</code> pattern; letters, digits, space and <code>. , &amp; \' -</code> by default.'],
];

const html = fs.readFileSync(new URL('./template.html', import.meta.url), 'utf8')
  .replace('%%SVG%%', svg.replace('<svg id="uml"', '<svg id="uml" class="uml"'))
  .replace('%%ASVG%%', svgA)
  .replace('%%AMEND%%', amendHtml)
  .replace('%%SHAPES%%', shapeHtml)
  .replace('%%DEC%%', decHtml)
  .replace('%%KEPT%%', kept.map(k => `<li>${esc(k)}</li>`).join(''))
  .replace('%%CHECKS%%', chkHtml)
  .replace('%%QUERIES%%', JSON.stringify(Q).replace(/</g, '\\u003c'))
  .replace('%%ASSUME%%', assume.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${b}</td></tr>`).join(''))
  .replace('%%DDL%%', esc(ddl))
  .replace('%%W%%', W).replace('%%H%%', H);
fs.writeFileSync(outPath, html);
console.log('wrote', outPath, html.length, 'bytes; svg', W, 'x', H);
