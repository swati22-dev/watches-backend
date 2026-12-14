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

// ── integrity checks (each must fail)
const expectFail = async (name, fn) => { try { await fn(); console.log('FAIL (accepted):', name); } catch (e) { console.log('ok rejected:', name, '→', e.message.split('\n')[0]); } };
const anyV = await one('SELECT id FROM variants WHERE product_id=$1 LIMIT 1', [amatus]);
await expectFail('dial value in bezel slot', () => q('UPDATE variant_parts SET part_value_id=$1 WHERE variant_id=$2 AND part_type_id=$3', [V['blue-steel'].id, anyV.id, T.bezel]));
await expectFail('second value for same type', () => q('INSERT INTO variant_parts VALUES($1,$2,$3,$4)', [anyV.id, amatus, T.dial, V['blue-yg-pvd'].id]));
await expectFail('delete a value in use', () => q('DELETE FROM part_values WHERE id=$1', [V['blue-steel'].id]));
await expectFail('two default variants', () => q('UPDATE variants SET is_default=true WHERE product_id=$1', [amatus]));
await expectFail('duplicate combination', () => q(`INSERT INTO variants(product_id,sku,combination_key) SELECT product_id,'AMT-DUP',combination_key FROM variants WHERE id=$1`, [anyV.id]));
await expectFail('featured without rank', () => q('UPDATE variants SET is_featured=true WHERE id=$1', [anyV.id]));
await q(`INSERT INTO part_types(code,name) VALUES('clasp','Clasp')`);
const clasp = (await one(`SELECT id FROM part_types WHERE code='clasp'`)).id;
const cp = await one(`INSERT INTO parts(part_type_id,code,name) VALUES($1,'fold-clasp','Fold clasp') RETURNING id`, [clasp]);
const cv = await one(`INSERT INTO part_values(part_id,part_type_id,code,label,display_name) VALUES($1,$2,'steel','Steel','Steel') RETURNING id`, [cp.id, clasp]);
await expectFail('type not among product steps', () => q('INSERT INTO variant_parts VALUES($1,$2,$3,$4)', [anyV.id, amatus, clasp, cv.id]));

await expectFail('remove a step variants still use', () => q('DELETE FROM product_steps WHERE product_id=$1 AND part_type_id=$2', [amatus, T.bezel]));
console.log('steps still', (await one('SELECT count(*) c FROM product_steps WHERE product_id=$1', [amatus])).c);
// ── reads
const sel = { case: 'matte-yg-pvd' };
const selRows = Object.values(sel).map(c => `(${V[c].type}::integer,${V[c].id}::integer)`).join(',');
const left = await q(`
WITH sel(part_type_id, part_value_id) AS (VALUES ${selRows})
SELECT pt.code AS step, array_agg(DISTINCT pv.code ORDER BY pv.code) AS still_possible
  FROM variant_parts vp
  JOIN variants v     ON v.id = vp.variant_id AND v.status = 'active'
  JOIN part_values pv ON pv.id = vp.part_value_id
  JOIN part_types pt  ON pt.id = vp.part_type_id
 WHERE vp.product_id = $1
   AND NOT EXISTS (SELECT 1 FROM sel s
                    WHERE s.part_type_id <> vp.part_type_id
                      AND NOT EXISTS (SELECT 1 FROM variant_parts x
                                       WHERE x.variant_id = vp.variant_id
                                         AND x.part_type_id = s.part_type_id
                                         AND x.part_value_id = s.part_value_id))
 GROUP BY pt.code, pt.sort_order ORDER BY pt.sort_order`, [amatus]);
console.log('choices left after gold case:'); for (const r of left.rows) console.log('  ', r.step, r.still_possible.join(', '));

const full = { case: 'matte-steel', bezel: 'fluted-steel', dial: 'blue-steel', strap: 'steel-polished-steel-bars' };
const res = await one(`SELECT v.sku, coalesce(v.price,p.base_price) AS price FROM variants v JOIN products p ON p.id=v.product_id
   WHERE v.product_id=$1 AND v.combination_key=$2 AND v.status='active'`, [amatus, key(full)]);
console.log('resolve:', res);

// ── scale: 999 more products × 90 variants, then time the PLP filter query
console.log('seeding 999 more products…');
await q('BEGIN');
for (let i = 2; i <= 1000; i++) { const pid = await addProduct(`watch-${i}`, i, 1500 + (i % 20) * 50); await seedVariants(pid, `W${i}`); }
await q('COMMIT');
await q('ANALYZE');
console.log((await one(`SELECT (SELECT count(*) FROM products) p, (SELECT count(*) FROM variants) v, (SELECT count(*) FROM variant_parts) vp`)));

const plp = `
SELECT p.code, p.title, p.from_price, p.variant_count
  FROM products p
 WHERE p.status = 'active'
   AND p.from_price BETWEEN $1 AND $2
   AND EXISTS (SELECT 1 FROM variant_parts vp
                 JOIN part_values pv ON pv.id = vp.part_value_id
                 JOIN variants v ON v.id = vp.variant_id AND v.status = 'active'
                WHERE vp.product_id = p.id
                  AND vp.part_type_id = $3
                  AND pv.attributes @> $4::jsonb)
 ORDER BY p.plp_sort_rank, p.id
 LIMIT 24 OFFSET 0`;
for (let k = 0; k < 2; k++) {
  const t = performance.now();
  const r = await q(plp, [1500, 1900, T.dial, JSON.stringify({ colour: 'blue' })]);
  console.log(`PLP filter (blue dial, £1500–1900): ${r.rows.length} rows in ${(performance.now() - t).toFixed(1)} ms`);
}
const t2 = performance.now();
await q(`SELECT v.id, v.sku, coalesce(v.price,p.base_price) price, array_agg(vp.part_value_id) vals
           FROM variants v JOIN products p ON p.id=v.product_id JOIN variant_parts vp ON vp.variant_id=v.id
          WHERE p.slug='watch-500' AND v.status='active' GROUP BY v.id, p.base_price`);
console.log(`PDP load 90 variants + values: ${(performance.now() - t2).toFixed(1)} ms`);
console.log((await q('EXPLAIN ' + plp.replace(/\$1/,'1500').replace(/\$2/,'1900').replace(/\$3/,String(T.dial)).replace(/\$4/,`'{"colour":"blue"}'`))).rows.map(r=>r['QUERY PLAN']).join('\n'));

for (let k = 0; k < 3; k++) {
  const t3 = performance.now();
  const rr = await one(`SELECT v.sku, coalesce(v.price,p.base_price) AS price, v.media FROM variants v JOIN products p ON p.id=v.product_id
     WHERE v.product_id=$1 AND v.combination_key=$2 AND v.status='active'`, [amatus, key(full)]);
  console.log(`resolve at scale: ${rr.sku} in ${(performance.now() - t3).toFixed(2)} ms`);
}
// cascade delete of a product
await q(`DELETE FROM products WHERE code='watch-1000'`);
console.log('delete product cascades ok; variants left', (await one('SELECT count(*) c FROM variants')).c);
