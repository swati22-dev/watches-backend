import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const ddl = fs.readFileSync(process.argv[2], 'utf8');
const db = new PGlite();
await db.exec(ddl);
console.log('DDL ok');

const q = (s, p) => db.query(s, p);
const one = async (s, p) => (await q(s, p)).rows[0];

// ── part types
for (const [code, name, so] of [['case','Case',1],['bezel','Bezel',2],['dial','Dial',3],['strap','Strap',4]])
  await q('INSERT INTO part_types(code,name,sort_order) VALUES($1,$2,$3)', [code, name, so]);
const T = Object.fromEntries((await q('SELECT code,id FROM part_types')).rows.map(r => [r.code, r.id]));

// ── parts + values (from the baseline artifact)
const fams = [
  ['case','modus-case','Modus Case',[['matte-steel','Matte steel','Steel matt',{metal:'steel',finish:'matte'}],['matte-yg-pvd','Matte yellow gold PVD','Gold matt',{metal:'yg-pvd',finish:'matte'}]]],
  ['bezel','chamfered-bezel','Chamfered Bezel',[['chamfered-steel','Chamfered steel','Steel',{metal:'steel',pattern:'chamfered'}],['chamfered-yg-pvd','Chamfered YG PVD','Gold',{metal:'yg-pvd',pattern:'chamfered'}]]],
  ['bezel','fluted-bezel','Fluted Bezel',[['fluted-steel','Fluted steel','Fluted steel',{metal:'steel',pattern:'fluted'}],['fluted-yg-pvd','Fluted YG PVD','Fluted gold',{metal:'yg-pvd',pattern:'fluted'}]]],
  ['dial','apex-dial','Apex Dial',['black','gold','steel','blue','off-white'].flatMap(c=>['steel','yg-pvd'].map(i=>[`${c}-${i}`,`${c} dial, ${i} indexes`,`${c} dial ${i==='steel'?'steel':'gold'} single`,{colour:c,indexes:i}]))],
  ['strap','metal-bar-bracelet','Metal Bar Bracelet',[['steel-polished-steel-bars','Steel, polished steel inner bars','Metal bar',{material:'steel',hardware_metal:'steel'}]]],
  ['strap','metal-rivet-bracelet','Metal Rivet Bracelet',[['steel-polished-rivets','Steel, polished inner rivets','Rivet steel',{material:'steel',hardware_metal:'steel'}],['steel-polished-yg-rivets','Steel, polished YG inner rivets','Rivet gold',{material:'steel',hardware_metal:'yg-pvd'}]]],
  ['strap','leather-strap','Leather Strap',[['brown-steel-buckle','Brown leather, steel buckle','Brown',{colour:'brown',material:'leather',hardware_metal:'steel'}],['brown-gold-buckle','Brown leather, gold buckle','Brown',{colour:'brown',material:'leather',hardware_metal:'yg-pvd'}],['black-steel-buckle','Black leather, steel buckle','Black',{colour:'black',material:'leather',hardware_metal:'steel'}],['black-gold-buckle','Black leather, gold buckle','Black',{colour:'black',material:'leather',hardware_metal:'yg-pvd'}]]],
];
const V = {}; // value code -> {id,type}
let fo = 0;
for (const [type, code, name, vals] of fams) {
  const p = await one('INSERT INTO parts(part_type_id,code,name,sort_order) VALUES($1,$2,$3,$4) RETURNING id', [T[type], code, name, ++fo]);
  let so = 0;
  for (const [vc, label, dn, attrs] of vals) {
    const r = await one('INSERT INTO part_values(part_id,part_type_id,code,label,display_name,attributes,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', [p.id, T[type], vc, label, dn, JSON.stringify(attrs), ++so]);
    V[vc] = { id: r.id, type: T[type] };
  }
}
console.log('part values', Object.keys(V).length);

// ── product + steps
const engraving = { surcharge: 0, fonts: [{code:'font-1',label:'Font 1'},{code:'font-2',label:'Font 2'}],
  locations: [{code:'dial',label:'Dial',max_chars:10,fonts:['font-1','font-2'],default_font:'font-1'},
              {code:'back',label:'Back',max_chars:16,fonts:['font-1'],default_font:'font-1'},
              {code:'side',label:'Side (plaque)',max_chars:20,fonts:['font-1'],default_font:'font-1'}] };
async function addProduct(code, rank, price) {
  const p = await one(`INSERT INTO products(code,slug,name,title,status,base_price,plp_sort_rank,engraving,seo,plp,published_at)
     VALUES($1,$1,$2,$2,'active',$3,$4,$5,$6,$7,now()) RETURNING id`,
    [code, code[0].toUpperCase()+code.slice(1), price, rank, JSON.stringify(engraving),
     JSON.stringify({meta_title:`${code} watch`}), JSON.stringify({card_specs:['Dial','Strap','Case','Movement'],show_from_price:true})]);
  for (const [t, label, gb, so] of [['dial','Dial','colour',1],['case','Case',null,2],['bezel','Bezel',null,3],['strap','Bracelet / strap & clasp',null,4]])
    await q('INSERT INTO product_steps VALUES($1,$2,$3,$4,$5)', [p.id, T[t], label, gb, so]);
  return p.id;
}
const key = sel => Object.values(sel).map(c => V[c]).sort((a,b)=>a.type-b.type).map(v=>`${v.type}:${v.id}`).join('|');
const colours = { black:'BK', gold:'GD', steel:'ST', blue:'BL', 'off-white':'OW' };
const ab = { 'chamfered-steel':'CS','fluted-steel':'FS','chamfered-yg-pvd':'CG','fluted-yg-pvd':'FG','matte-steel':'MS','matte-yg-pvd':'MG',
  'steel-polished-steel-bars':'BAR','steel-polished-rivets':'RVS','steel-polished-yg-rivets':'RVG','brown-steel-buckle':'BRS','brown-gold-buckle':'BRG','black-steel-buckle':'BKS','black-gold-buckle':'BKG' };
const rules = [
  ['matte-steel',['chamfered-steel','fluted-steel'],'steel',['steel-polished-steel-bars','steel-polished-rivets','brown-steel-buckle','black-steel-buckle']],
  ['matte-steel',['chamfered-yg-pvd','fluted-yg-pvd'],'yg-pvd',['steel-polished-yg-rivets','brown-gold-buckle','black-gold-buckle']],
  ['matte-yg-pvd',['chamfered-yg-pvd','fluted-yg-pvd'],'yg-pvd',['brown-gold-buckle','black-gold-buckle']],
];
async function seedVariants(pid, prefix, bulk) {
  let n = 0; const rows = [];
  for (const [cs, bezels, idx, straps] of rules) for (const bz of bezels) for (const c of Object.keys(colours)) for (const st of straps) {
    const dial = `${c}-${idx}`; const sel = { case: cs, bezel: bz, dial, strap: st };
    const sku = `${prefix}-${ab[cs]}-${ab[bz]}-${colours[c]}${idx==='steel'?'S':'G'}-${ab[st]}`;
    rows.push([sel, sku, n === 0]); n++;
  }
  for (const [sel, sku, isDef] of rows) {
    const v = await one(`INSERT INTO variants(product_id,sku,combination_key,is_default,media) VALUES($1,$2,$3,$4,$5) RETURNING id`,
      [pid, sku, key(sel), isDef, JSON.stringify({front:`/renders/${prefix}/${sku}/front.webp`})]);
    for (const c of Object.values(sel)) await q('INSERT INTO variant_parts VALUES($1,$2,$3,$4)', [v.id, pid, V[c].type, V[c].id]);
  }
  await q(`UPDATE products p SET from_price = s.mn, variant_count = s.n FROM
     (SELECT min(coalesce(v.price,pp.base_price)) mn, count(*) n FROM variants v JOIN products pp ON pp.id=v.product_id
       WHERE v.product_id=$1 AND v.status='active') s WHERE p.id=$1`, [pid]);
  return n;
}
const amatus = await addProduct('amatus', 1, 1800);
console.log('amatus variants', await seedVariants(amatus, 'AMT'));


// ── clone Amatus into 999 products in SQL, then vary them so facet counts differ
await q(`INSERT INTO products (code, slug, name, title, status, base_price, plp_sort_rank, engraving, seo, plp, published_at)
         SELECT 'watch-'||g, 'watch-'||g, 'Watch '||g, 'Watch '||g, 'active', 1500 + (g % 20) * 50, g,
                (SELECT engraving FROM products WHERE id = $1), '{}', '{}', now()
           FROM generate_series(2, 1000) g`, [amatus]);
await q(`INSERT INTO product_steps SELECT p.id, s.part_type_id, s.label, s.group_by, s.sort_order
           FROM products p CROSS JOIN product_steps s WHERE s.product_id = $1 AND p.id <> $1`, [amatus]);
await q(`INSERT INTO variants (product_id, sku, combination_key, is_default, media)
         SELECT p.id, 'W' || p.id || substr(v.sku, 4), v.combination_key, v.is_default, v.media
           FROM products p CROSS JOIN variants v WHERE v.product_id = $1 AND p.id <> $1`, [amatus]);
await q(`INSERT INTO variant_parts
         SELECT nv.id, nv.product_id, vp.part_type_id, vp.part_value_id
           FROM variants nv JOIN variants ov ON ov.product_id = $1 AND ov.combination_key = nv.combination_key
           JOIN variant_parts vp ON vp.variant_id = ov.id WHERE nv.product_id <> $1`, [amatus]);
// vary: every 3rd product has no gold case, every 5th no blue dial (by deactivating builds)
await q(`UPDATE variants v SET status = 'inactive' FROM variant_parts vp JOIN part_values pv ON pv.id = vp.part_value_id
          WHERE vp.variant_id = v.id AND v.product_id % 3 = 0 AND pv.code = 'matte-yg-pvd'`);
await q(`UPDATE variants v SET status = 'inactive' FROM variant_parts vp JOIN part_values pv ON pv.id = vp.part_value_id
          WHERE vp.variant_id = v.id AND v.product_id % 5 = 0 AND pv.attributes->>'colour' = 'blue'`);
await q(`UPDATE variants SET is_default = false WHERE status = 'inactive'`);
await q(`UPDATE products p SET from_price = s.mn, variant_count = s.n FROM
          (SELECT v.product_id, min(coalesce(v.price, pp.base_price)) mn, count(*) n FROM variants v JOIN products pp ON pp.id = v.product_id
            WHERE v.status = 'active' GROUP BY v.product_id) s WHERE p.id = s.product_id`);
await q('ANALYZE');
console.log(await one(`SELECT (SELECT count(*) FROM products) p, (SELECT count(*) FROM variants WHERE status='active') v_active, (SELECT count(*) FROM variant_parts) vp`));
const time = async (label, sql, params, n = 3) => { let best = 1e9, rows;
  for (let i = 0; i < n; i++) { const t = performance.now(); rows = (await q(sql, params)).rows; best = Math.min(best, performance.now() - t); }
  console.log(`${label}: ${rows.length} rows, best of ${n} ${best.toFixed(1)} ms`); return rows; };

// ── A. current design: through variant_parts
const multiA = `
SELECT p.code FROM products p
 WHERE p.status = 'active' AND p.from_price BETWEEN $1 AND $2
   AND EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.status = 'active'
        AND EXISTS (SELECT 1 FROM variant_parts vp JOIN part_values pv ON pv.id = vp.part_value_id
                     WHERE vp.variant_id = v.id AND vp.part_type_id = $3 AND pv.attributes->>'colour' = ANY($4::text[]))
        AND EXISTS (SELECT 1 FROM variant_parts vp JOIN part_values pv ON pv.id = vp.part_value_id
                     WHERE vp.variant_id = v.id AND vp.part_type_id = $5 AND pv.attributes->>'metal' = ANY($6::text[])))
 ORDER BY p.plp_sort_rank, p.id LIMIT 24`;
const facetA = `
SELECT pv.attributes->>'colour' AS value, count(DISTINCT vp.product_id) AS products
  FROM variant_parts vp JOIN part_values pv ON pv.id = vp.part_value_id
  JOIN variants v ON v.id = vp.variant_id AND v.status = 'active'
  JOIN products p ON p.id = vp.product_id AND p.status = 'active'
 WHERE vp.part_type_id = $1 AND pv.attributes ? 'colour' GROUP BY 1 ORDER BY 1`;
await time('A multi-filter blue dial + gold case', multiA, [0, 99999, T.dial, ['blue'], T.case, ['yg-pvd']]);
const fa = await time('A facet dial.colour', facetA, [T.dial]);
console.log('   A counts', fa.map(r => `${r.value}=${r.products}`).join(' '));

// ── B. derived product_facet_sets
// product_facet_sets comes from schema.sql (amendment A1)
const refresh = `
WITH f(part_type, attr) AS (VALUES ('dial','colour'), ('case','metal'), ('strap','material')),
vf AS (SELECT v.id, v.product_id, jsonb_object_agg(f.part_type || '.' || f.attr, pv.attributes->>f.attr) AS facets
         FROM variants v JOIN variant_parts vp ON vp.variant_id = v.id
         JOIN part_values pv ON pv.id = vp.part_value_id JOIN part_types pt ON pt.id = vp.part_type_id
         JOIN f ON f.part_type = pt.code AND pv.attributes ? f.attr
        WHERE v.status = 'active' AND ($1::int IS NULL OR v.product_id = $1)
        GROUP BY v.id, v.product_id)
INSERT INTO product_facet_sets SELECT product_id, facets, count(*) FROM vf GROUP BY 1, 2`;
let t0 = performance.now(); await q(refresh, [null]); console.log(`B full refresh ${(performance.now() - t0).toFixed(0)} ms`);
t0 = performance.now(); await q('DELETE FROM product_facet_sets WHERE product_id = $1', [amatus]); await q(refresh, [amatus]);
console.log(`B refresh one product ${(performance.now() - t0).toFixed(1)} ms`);
await q('ANALYZE product_facet_sets');
console.log(await one('SELECT count(*) sets, round(avg(c),1) per_product FROM (SELECT product_id, count(*) c FROM product_facet_sets GROUP BY 1) x'));
const multiB = `
SELECT p.code FROM products p
 WHERE p.status = 'active' AND p.from_price BETWEEN $1 AND $2
   AND EXISTS (SELECT 1 FROM product_facet_sets s WHERE s.product_id = p.id
                 AND s.facets->>'dial.colour' = ANY($3::text[]) AND s.facets->>'case.metal' = ANY($4::text[]))
 ORDER BY p.plp_sort_rank, p.id LIMIT 24`;
const facetB = `
SELECT s.facets->>'dial.colour' AS value, count(DISTINCT s.product_id) AS products
  FROM product_facet_sets s JOIN products p ON p.id = s.product_id AND p.status = 'active'
 WHERE s.facets ? 'dial.colour' AND ($1::text[] IS NULL OR s.facets->>'case.metal' = ANY($1))
 GROUP BY 1 ORDER BY 1`;
const ra = (await q(multiA, [0, 99999, T.dial, ['blue'], T.case, ['yg-pvd']])).rows.map(r => r.code).join();
const rb = (await time('B multi-filter blue dial + gold case', multiB, [0, 99999, ['blue'], ['yg-pvd']])).map(r => r.code).join();
console.log('   A and B return the same page:', ra === rb);
const fb = await time('B facet dial.colour', facetB, [null]);
console.log('   B counts', fb.map(r => `${r.value}=${r.products}`).join(' '), '| same as A:', JSON.stringify(fa) === JSON.stringify(fb));
const fb2 = await time('B facet dial.colour given case.metal=yg-pvd', facetB, [['yg-pvd']]);
console.log('   ', fb2.map(r => `${r.value}=${r.products}`).join(' '));
const cnt = `SELECT count(*) FROM products p WHERE p.status='active' AND EXISTS (SELECT 1 FROM product_facet_sets s WHERE s.product_id=p.id AND s.facets->>'dial.colour' = ANY($1::text[]))`;
await time('B total count for blue dial', cnt, [['blue']]);
