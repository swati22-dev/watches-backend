// Watches admin: a small hash-routed screen over /api/v1/admin (api-design.md §3). No build step, no framework.
// Every PATCH/PUT sends the `updatedAt` the screen last read, so two people editing the same record get a clear 409.
// All inputs are form fields, dropdowns and checkboxes; the screen builds the JSON the API expects.

const API = '/api/v1/admin';
const view = document.getElementById('view');
const NEW = '__new__';
const CURRENCIES = ['GBP', 'EUR', 'USD', 'CHF', 'AED', 'INR'];
const SPEC_LABELS = ['Movement'];

// ---------------------------------------------------------------- helpers

/** h('div', { class: 'x', onclick: fn }, child, 'text', [more]) */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el[k] = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') el[k] = Boolean(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({ success: false, error: { code: 'BAD_RESPONSE', message: `HTTP ${res.status}` } }));
  if (!json.success) throw Object.assign(new Error(json.error?.message ?? 'Request failed'), json.error);
  return json.meta ? { items: json.data, meta: json.meta } : json.data;
}

function toast(message, details, isError = false) {
  const line = (d) => [
    d.field ?? d.location ?? (d.index !== undefined ? `build ${d.index + 1}` : ''),
    d.field || d.location || d.index !== undefined ? ': ' : '',
    d.message ?? JSON.stringify(d),
    d.usedBy ? ` (${d.usedBy.join(', ')}${d.total > d.usedBy.length ? ', …' : ''})` : '',
  ];
  const list = Array.isArray(details) && details.length ? h('ul', {}, details.slice(0, 12).map((d) => h('li', {}, line(d)))) : null;
  const el = h('div', { class: `toast${isError ? ' error' : ''}` }, message, list);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), isError ? 9000 : 3500);
}

/** Runs an action, shows success or the API error (with its details). Returns undefined on failure. */
async function attempt(fn, ok) {
  try {
    const result = await fn();
    if (ok) toast(ok);
    return result ?? true;
  } catch (e) {
    toast(e.code ? `${e.message} (${e.code})` : e.message, e.details, true);
    return undefined;
  }
}

const field = (label, input, hint, cls) =>
  h('div', { class: `field ${cls ?? ''}` }, h('label', {}, label), input?.el ?? input, hint ? h('div', { class: 'hint' }, hint) : null);
const section = (title, ...children) => h('fieldset', { class: 'section' }, h('legend', {}, title), h('div', { class: 'form' }, children));
const badge = (text) => h('span', { class: `badge ${text}` }, text);
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
const go = (hash) => (location.hash = hash);
const text = (value, attrs = {}) => h('input', { value: value ?? '', ...attrs });
const prose = (value, rows = 3) => h('textarea', { class: 'plain', rows }, value ?? '');
/** '' → undefined, so empty fields are left out of the body */
const val = (el) => el.value.trim() || undefined;
/** drops undefined and '' values */
const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== ''));
const commaList = (el) => el.value.split(',').map((s) => s.trim()).filter(Boolean);

function pager(meta, onPage) {
  if (!meta || meta.totalPages <= 1) return h('div', { class: 'pager muted' }, meta ? `${meta.total} total` : '');
  return h('div', { class: 'pager' },
    h('span', { class: 'muted' }, `${meta.total} total · page ${meta.page} of ${meta.totalPages}`),
    h('button', { class: 'small', disabled: meta.page <= 1, onclick: () => onPage(meta.page - 1) }, '‹ Prev'),
    h('button', { class: 'small', disabled: meta.page >= meta.totalPages, onclick: () => onPage(meta.page + 1) }, 'Next ›'),
  );
}

function render(...nodes) {
  view.replaceChildren(...nodes);
}

// ---------------------------------------------------------------- reusable inputs

/** A dropdown of known values plus "New…", which shows a text box. `get()` returns the chosen or typed value. */
function selectWithNew(values, current = '', opts = {}) {
  const list = [...new Set([...values, ...(current ? [current] : [])])];
  const select = h('select', {},
    h('option', { value: '' }, opts.emptyLabel ?? 'Choose…'),
    list.map((v) => h('option', { value: v, selected: v === current }, opts.labels?.[v] ?? v)),
    opts.allowNew === false ? null : h('option', { value: NEW }, '＋ New…'));
  const input = h('input', { placeholder: opts.placeholder ?? 'type a new value', hidden: true });
  const get = () => (select.value === NEW ? input.value.trim() : select.value);
  select.onchange = () => {
    input.hidden = select.value !== NEW;
    if (!input.hidden) input.focus();
    opts.onchange?.(get());
  };
  input.oninput = () => opts.onchange?.(get());
  return { el: h('div', { class: 'combo' }, select, input), get };
}

/** Checkboxes for picking several values; keeps the order of `options`. */
function checkGroup(options, selected = []) {
  const boxes = options.map((o) => [o.value, h('input', { type: 'checkbox', checked: selected.includes(o.value), disabled: o.disabled })]);
  const el = h('div', { class: 'checks' }, boxes.map(([, box], i) => h('label', { class: options[i].disabled ? 'muted' : '' }, box, ' ', options[i].label)));
  return { el, get: () => boxes.filter(([, b]) => b.checked).map(([v]) => v), setAll: (on) => boxes.forEach(([, b]) => !b.disabled && (b.checked = on)) };
}

/** A list of text rows (e.g. image URLs) with add / remove. */
function listEditor(values = [], placeholder = '') {
  const rows = h('div', { class: 'rows' });
  const addRow = (v = '') => {
    const input = h('input', { value: v, placeholder });
    const row = h('div', { class: 'row' }, input, h('button', { class: 'small danger', type: 'button', onclick: () => row.remove() }, 'Remove'));
    rows.append(row);
  };
  values.forEach((v) => addRow(v));
  const el = h('div', {}, rows, h('button', { class: 'small', type: 'button', onclick: () => addRow() }, '＋ Add'));
  return { el, get: () => [...rows.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean) };
}

/**
 * Option attributes as rows of [attribute ▾] [value ▾]. Both dropdowns offer what other options already use
 * (`known`: attribute → values), and "New…" for anything else.
 */
function attributesEditor(attrs = {}, known = {}) {
  const rows = h('div', { class: 'rows' });
  const entries = [];
  const addRow = (key = '', value = '') => {
    const valueHost = h('div', { class: 'grow' });
    let valueInput;
    const drawValue = (k, v = '') => {
      valueInput = selectWithNew([...(known[k] ?? [])].sort(), v, { emptyLabel: 'value…', placeholder: 'e.g. blue' });
      valueHost.replaceChildren(valueInput.el);
    };
    const keyInput = selectWithNew(Object.keys(known).sort(), key, { emptyLabel: 'attribute…', placeholder: 'e.g. colour', onchange: (k) => drawValue(k) });
    drawValue(key, value);
    const entry = { get: () => [keyInput.get(), valueInput.get()] };
    const row = h('div', { class: 'row' }, h('div', { class: 'grow' }, keyInput.el), valueHost,
      h('button', { class: 'small danger', type: 'button', onclick: () => { row.remove(); entries.splice(entries.indexOf(entry), 1); } }, 'Remove'));
    entries.push(entry);
    rows.append(row);
  };
  Object.entries(attrs).forEach(([k, v]) => addRow(k, v));
  if (!entries.length) addRow();
  const el = h('div', {}, rows, h('button', { class: 'small', type: 'button', onclick: () => addRow() }, '＋ Add attribute'));
  return { el, get: () => Object.fromEntries(entries.map((e) => e.get()).filter(([k, v]) => k && v)) };
}

/** Engraving rules: offered or not, surcharge, a fonts table and a locations table (fonts as checkboxes, default font as a dropdown). */
function engravingEditor(engraving) {
  const offered = h('input', { type: 'checkbox', checked: Boolean(engraving) });
  const surcharge = text(engraving?.surcharge ?? '0.00', { placeholder: '0.00' });
  const fonts = (engraving?.fonts ?? [{ code: 'font-1', label: 'Font 1' }]).map((f) => ({ ...f }));
  const locations = (engraving?.locations ?? []).map((l) => ({ ...l, fonts: [...l.fonts] }));
  const fontBody = h('tbody');
  const locBody = h('tbody');

  const drawFonts = () => fontBody.replaceChildren(...fonts.map((f, i) => h('tr', {},
    h('td', {}, text(f.code, { placeholder: 'font-1', onchange: (e) => { f.code = e.target.value.trim(); drawLocations(); } })),
    h('td', {}, text(f.label, { placeholder: 'Font 1', oninput: (e) => { f.label = e.target.value; } })),
    h('td', {}, h('button', { class: 'small danger', type: 'button', onclick: () => { fonts.splice(i, 1); drawFonts(); drawLocations(); } }, 'Remove')))));

  const drawLocations = () => {
    const codes = fonts.map((f) => f.code).filter(Boolean);
    locBody.replaceChildren(...locations.map((l, i) => {
      const defaultHost = h('div');
      const drawDefault = () => {
        if (!l.fonts.includes(l.defaultFont)) l.defaultFont = l.fonts[0] ?? '';
        defaultHost.replaceChildren(h('select', { onchange: (e) => { l.defaultFont = e.target.value; } },
          l.fonts.length ? l.fonts.map((c) => h('option', { value: c, selected: c === l.defaultFont }, c)) : h('option', { value: '' }, 'tick a font')));
      };
      drawDefault();
      return h('tr', {},
        h('td', {}, text(l.code, { placeholder: 'dial', oninput: (e) => { l.code = e.target.value.trim(); } })),
        h('td', {}, text(l.label, { placeholder: 'Dial', oninput: (e) => { l.label = e.target.value; } })),
        h('td', {}, h('input', { type: 'number', min: 1, max: 50, value: l.maxChars ?? 10, oninput: (e) => { l.maxChars = Number(e.target.value); } })),
        h('td', {}, h('div', { class: 'checks' }, codes.map((c) => h('label', {},
          h('input', { type: 'checkbox', checked: l.fonts.includes(c), onchange: (e) => {
            l.fonts = e.target.checked ? [...l.fonts, c] : l.fonts.filter((x) => x !== c);
            drawDefault();
          } }), ' ', c)))),
        h('td', {}, defaultHost),
        h('td', {}, text(l.charset ?? '', { placeholder: 'default', title: "Regular expression. Empty = letters, digits, space and . , & ' -", oninput: (e) => { l.charset = e.target.value || undefined; } })),
        h('td', {}, h('button', { class: 'small danger', type: 'button', onclick: () => { locations.splice(i, 1); drawLocations(); } }, 'Remove')));
    }));
  };
  drawFonts();
  drawLocations();

  const body = h('div', { hidden: !engraving },
    h('div', { class: 'form' }, field('Surcharge', surcharge, 'Charged once per watch when anything is engraved')),
    h('h3', {}, 'Fonts'),
    h('table', {}, h('thead', {}, h('tr', {}, ['Code', 'Label', ''].map((t) => h('th', {}, t)))), fontBody),
    h('button', { class: 'small', type: 'button', onclick: () => { fonts.push({ code: '', label: '' }); drawFonts(); } }, '＋ Add font'),
    h('h3', {}, 'Locations'),
    h('table', {}, h('thead', {}, h('tr', {}, ['Code', 'Label', 'Max characters', 'Fonts', 'Default font', 'Allowed characters', ''].map((t) => h('th', {}, t)))), locBody),
    h('button', { class: 'small', type: 'button', onclick: () => { locations.push({ code: '', label: '', maxChars: 10, fonts: codes0(), defaultFont: '' }); drawLocations(); } }, '＋ Add location'));
  const codes0 = () => fonts.map((f) => f.code).filter(Boolean).slice(0, 1);
  offered.onchange = () => (body.hidden = !offered.checked);

  return {
    el: h('div', {}, h('label', { class: 'check inline' }, offered, ' This watch can be engraved'), body),
    get: () => offered.checked
      ? {
          surcharge: surcharge.value.trim() || '0.00',
          fonts: fonts.filter((f) => f.code).map((f) => ({ code: f.code, label: f.label || f.code })),
          locations: locations.map((l) => clean({ code: l.code, label: l.label, maxChars: l.maxChars ?? 10, fonts: l.fonts, defaultFont: l.defaultFont, charset: l.charset })),
        }
      : null,
  };
}

// ---------------------------------------------------------------- reference data (cached)

let partTypesCache;
async function partTypes(refresh = false) {
  if (!partTypesCache || refresh) partTypesCache = await api('GET', '/part-types');
  return partTypesCache;
}

let catalogCache;
/** Every option, by part type code, plus the attributes (and their values) each part type's options use. */
async function catalog(refresh = false) {
  if (catalogCache && !refresh) return catalogCache;
  const parts = [];
  for (let page = 1; ; page++) {
    const r = await api('GET', `/parts?pageSize=100&page=${page}`);
    parts.push(...r.items);
    if (page >= r.meta.totalPages) break;
  }
  const details = await Promise.all(parts.map((p) => api('GET', `/parts/${p.id}`)));
  const byType = {};
  const attrs = {};
  const allAttrs = {};
  for (const part of details)
    for (const v of part.values) {
      const active = v.isActive && part.isActive;
      (byType[part.partType] ??= []).push({ key: v.key, code: v.code, label: `${part.name} — ${v.label}${active ? '' : ' (inactive)'}`, active });
      for (const [k, x] of Object.entries(v.attributes)) {
        ((attrs[part.partType] ??= {})[k] ??= new Set()).add(x);
        (allAttrs[k] ??= new Set()).add(x);
      }
    }
  catalogCache = { byType, attrs, allAttrs };
  return catalogCache;
}
const forgetCatalog = () => (catalogCache = undefined);

// ---------------------------------------------------------------- products

async function productsList(state = { page: 1, q: '', status: '' }) {
  const params = new URLSearchParams({ page: state.page, pageSize: 25 });
  if (state.q) params.set('q', state.q);
  if (state.status) params.set('status', state.status);
  const data = await api('GET', `/products?${params}`);
  const q = h('input', { type: 'search', placeholder: 'Search code, slug, name', value: state.q });
  const status = h('select', {}, ['', 'draft', 'active', 'archived'].map((s) => h('option', { value: s, selected: s === state.status }, s || 'Any status')));
  const apply = () => productsList({ page: 1, q: q.value.trim(), status: status.value });
  q.onkeydown = (e) => e.key === 'Enter' && apply();
  status.onchange = apply;
  render(
    h('div', { class: 'bar' }, h('h1', {}, 'Products'), h('span', { class: 'grow' }), q, status, h('button', { class: 'primary', onclick: () => go('#/products/new') }, 'New product')),
    data.items.length
      ? h('table', {},
          h('tr', {}, ['Code', 'Title', 'Status', 'Base price', 'From', 'Builds', 'Updated'].map((t, i) => h('th', { class: i >= 3 && i <= 5 ? 'num' : '' }, t))),
          data.items.map((p) => h('tr', { class: 'click', onclick: () => go(`#/products/${p.id}`) },
            h('td', {}, h('code', {}, p.code)), h('td', {}, p.title), h('td', {}, badge(p.status)),
            h('td', { class: 'num' }, `${p.basePrice} ${p.currency}`), h('td', { class: 'num' }, p.fromPrice ?? '—'),
            h('td', { class: 'num' }, p.variantCount), h('td', { class: 'muted' }, fmtDate(p.updatedAt)))))
      : h('div', { class: 'panel empty' }, 'No products match.'),
    pager(data.meta, (page) => productsList({ ...state, page })),
  );
}

async function productPage(id, tab = 'details') {
  const isNew = id === 'new';
  const p = isNew ? null : await api('GET', `/products/${id}`);
  const reload = () => productPage(id, tab).then(() => tab === 'builds' && buildsTab(p));
  const head = h('div', {},
    h('div', { class: 'crumbs' }, h('a', { href: '#/products' }, 'Products'), ' / ', isNew ? 'New' : p.code),
    h('div', { class: 'bar' },
      h('h1', {}, isNew ? 'New product' : p.title), isNew ? null : badge(p.status), h('span', { class: 'grow' }),
      isNew ? null : [
        p.status !== 'active' ? h('button', { class: 'primary', onclick: async () => (await attempt(() => api('POST', `/products/${id}/publish`), 'Published')) && reload() }, 'Publish') : null,
        p.status === 'active' ? h('button', { onclick: async () => (await attempt(() => api('POST', `/products/${id}/archive`), 'Archived')) && reload() }, 'Archive') : null,
        p.status === 'active' ? h('a', { class: 'btn', href: `/api/v1/products/${p.slug}`, target: '_blank' }, 'Storefront JSON') : null,
        h('button', { class: 'danger', disabled: p.status === 'active', title: p.status === 'active' ? 'Archive it first' : '', onclick: async () => {
          if (!confirm(`Delete ${p.code} with its builds? This cannot be undone.`)) return;
          if (await attempt(() => api('DELETE', `/products/${id}`), 'Deleted')) go('#/products');
        } }, 'Delete'),
      ],
    ),
    isNew ? null : h('div', { class: 'muted' }, `From ${p.fromPrice ?? '—'} ${p.currency} · ${p.variantCount} active builds · updated ${fmtDate(p.updatedAt)}`),
    isNew ? null : h('div', { class: 'tabs' }, [['details', 'Details'], ['steps', 'Steps'], ['builds', 'Builds']].map(([k, label]) =>
      h('a', { href: `#/products/${id}/${k}`, class: k === tab ? 'active' : '' }, label))),
  );
  if (isNew || tab === 'details') return render(head, await productForm(p));
  if (tab === 'steps') return render(head, await stepsEditor(p));
  render(head, h('div', { id: 'builds' }));
  return p;
}

async function productForm(p) {
  const isNew = !p;
  const v = p ?? { currency: 'GBP', plpSortRank: 0, leadTimeWeeks: 4, engravedLeadTimeWeeks: 6, seo: {}, details: {}, media: {}, plp: {}, engraving: null };
  const types = await partTypes();
  const seo = v.seo ?? {};
  const details = v.details ?? {};
  const specs = details.specs ?? {};
  const media = v.media ?? {};
  const plp = v.plp ?? {};

  const f = {
    code: text(v.code, { disabled: !isNew, placeholder: 'e.g. amatus' }),
    slug: text(v.slug, { placeholder: 'e.g. amatus' }),
    name: text(v.name),
    title: text(v.title),
    basePrice: text(v.basePrice, { placeholder: '1800.00' }),
    currency: h('select', {}, [...new Set([...CURRENCIES, v.currency])].map((c) => h('option', { value: c, selected: c === v.currency }, c))),
    plpSortRank: h('input', { type: 'number', min: 0, value: v.plpSortRank }),
    leadTimeWeeks: h('input', { type: 'number', min: 1, max: 52, value: v.leadTimeWeeks }),
    engravedLeadTimeWeeks: h('input', { type: 'number', min: 1, max: 52, value: v.engravedLeadTimeWeeks }),
    // SEO
    metaTitle: text(seo.metaTitle),
    metaDescription: prose(seo.metaDescription, 2),
    canonicalUrl: text(seo.canonicalUrl, { placeholder: '/watches/amatus' }),
    ogImage: text(seo.ogImage, { placeholder: 'image URL' }),
    keywords: text((seo.keywords ?? []).join(', '), { placeholder: 'amatus, custom watch' }),
    // details
    shortDescription: prose(details.shortDescription, 2),
    description: prose(details.description, 5),
    movement: text(specs.movement, { placeholder: 'e.g. Swiss automatic' }),
    diameterMm: h('input', { type: 'number', min: 1, max: 100, step: '0.1', value: specs.diameterMm ?? '' }),
    waterResistance: text(specs.waterResistance, { placeholder: 'e.g. 5 ATM' }),
    markets: text((details.markets ?? []).join(', '), { placeholder: 'GB, US' }),
    warranty: prose(details.warranty, 2),
    delivery: prose(details.delivery, 2),
    // media
    plpCard: text(media.plpCard, { placeholder: 'listing card image URL (empty = default build front)' }),
    renderPattern: text(media.renderPattern, { placeholder: '/renders/amatus/{sku}/{view}.webp' }),
    gallery: listEditor(media.gallery, 'image URL'),
    lifestyle: listEditor(media.lifestyle, 'image URL'),
    // listing card
    badge: text(plp.badge, { placeholder: 'e.g. New' }),
    showFromPrice: h('input', { type: 'checkbox', checked: plp.showFromPrice ?? true }),
    cardSpecs: checkGroup(
      [...new Set([...types.map((t) => t.name), ...SPEC_LABELS, ...(plp.cardSpecs ?? [])])].map((x) => ({ value: x, label: x })),
      plp.cardSpecs ?? [],
    ),
    engraving: engravingEditor(v.engraving),
  };

  const save = async () => {
    const diameter = f.diameterMm.value === '' ? undefined : Number(f.diameterMm.value);
    const body = {
      slug: f.slug.value.trim(), name: f.name.value.trim(), title: f.title.value.trim(), basePrice: f.basePrice.value.trim(),
      currency: f.currency.value, plpSortRank: Number(f.plpSortRank.value), leadTimeWeeks: Number(f.leadTimeWeeks.value),
      engravedLeadTimeWeeks: Number(f.engravedLeadTimeWeeks.value),
      seo: clean({ metaTitle: val(f.metaTitle), metaDescription: val(f.metaDescription), canonicalUrl: val(f.canonicalUrl), ogImage: val(f.ogImage), keywords: commaList(f.keywords) }),
      details: clean({
        shortDescription: val(f.shortDescription), description: val(f.description),
        specs: clean({ movement: val(f.movement), diameterMm: diameter, waterResistance: val(f.waterResistance) }),
        markets: commaList(f.markets).map((m) => m.toUpperCase()), warranty: val(f.warranty), delivery: val(f.delivery),
      }),
      media: clean({ plpCard: val(f.plpCard), renderPattern: val(f.renderPattern), gallery: f.gallery.get(), lifestyle: f.lifestyle.get() }),
      plp: clean({ badge: val(f.badge), showFromPrice: f.showFromPrice.checked, cardSpecs: f.cardSpecs.get() }),
      engraving: f.engraving.get(),
    };
    const saved = await attempt(
      () => (isNew ? api('POST', '/products', { code: f.code.value.trim(), ...body }) : api('PATCH', `/products/${p.id}`, { ...body, updatedAt: p.updatedAt })),
      isNew ? 'Product created as draft' : 'Saved',
    );
    if (!saved) return;
    if (isNew) go(`#/products/${saved.id}/steps`);
    else productPage(p.id, 'details');
  };

  return h('div', { class: 'panel' },
    section('Basics',
      field('Code', f.code, isNew ? 'Lower case and hyphens; cannot change later' : 'Cannot change'),
      field('Slug (storefront URL)', f.slug), field('Name', f.name), field('Title', f.title),
      field('Base price', f.basePrice, 'Builds without their own price use this'), field('Currency', f.currency),
      field('Listing rank', f.plpSortRank, 'Lower shows first'), field('Lead time (weeks)', f.leadTimeWeeks), field('Engraved lead time (weeks)', f.engravedLeadTimeWeeks)),
    section('Listing card',
      field('Badge', f.badge), h('label', { class: 'check' }, f.showFromPrice, ' Show "from" price'),
      field('Specs shown on the card', f.cardSpecs, 'Part types take the value of the default build; Movement comes from the specs below', 'wide')),
    section('Details',
      field('Short description', f.shortDescription, null, 'wide'), field('Description', f.description, null, 'wide'),
      field('Movement', f.movement), field('Diameter (mm)', f.diameterMm), field('Water resistance', f.waterResistance),
      field('Markets', f.markets, 'Country codes, separated by commas'), field('Warranty', f.warranty, null, 'wide'), field('Delivery', f.delivery, null, 'wide')),
    section('Images',
      field('Listing card image', f.plpCard, null, 'wide'), field('Build render pattern', f.renderPattern, '{sku} and {view} (front, side, back) are filled in per build', 'wide'),
      field('Gallery', f.gallery, null, 'wide'), field('Lifestyle', f.lifestyle, null, 'wide')),
    section('SEO',
      field('Meta title', f.metaTitle), field('Canonical URL', f.canonicalUrl), field('Share image', f.ogImage),
      field('Meta description', f.metaDescription, null, 'wide'), field('Keywords', f.keywords, 'Separated by commas', 'wide')),
    h('fieldset', { class: 'section' }, h('legend', {}, 'Engraving'), f.engraving.el),
    h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: save }, isNew ? 'Create product' : 'Save changes')),
  );
}

async function stepsEditor(p) {
  const [types, cat, builds] = await Promise.all([partTypes(), catalog(), api('GET', `/products/${p.id}/variants?pageSize=1`)]);
  const hasBuilds = builds.meta.total > 0;
  const typeCode = (id) => types.find((t) => t.id === id)?.code;
  const rows = p.steps.map((s) => ({ ...s }));
  const body = h('tbody');
  const draw = () => body.replaceChildren(...rows.map((s, i) => {
    const groupKeys = Object.keys(cat.attrs[typeCode(s.partTypeId)] ?? {}).sort();
    return h('tr', {},
      h('td', {}, h('select', { disabled: Boolean(s.partType), onchange: (e) => { s.partTypeId = Number(e.target.value) || null; s.label ||= types.find((t) => t.id === s.partTypeId)?.name ?? ''; draw(); } },
        h('option', { value: '' }, 'Choose…'), types.map((t) => h('option', { value: t.id, selected: t.id === s.partTypeId }, `${t.name} (${t.code})`)))),
      h('td', {}, text(s.label, { oninput: (e) => { s.label = e.target.value; } })),
      h('td', {}, h('select', { onchange: (e) => { s.groupBy = e.target.value || null; } },
        h('option', { value: '' }, '(no grouping)'),
        [...new Set([...groupKeys, ...(s.groupBy ? [s.groupBy] : [])])].map((k) => h('option', { value: k, selected: k === s.groupBy }, k)))),
      h('td', {}, h('input', { type: 'number', value: s.sortOrder, min: 0, oninput: (e) => { s.sortOrder = Number(e.target.value); } })),
      h('td', {}, s.inUse ? h('span', { class: 'muted' }, 'used by builds') : h('button', { class: 'small danger', onclick: () => { rows.splice(i, 1); draw(); } }, 'Remove')));
  }));
  draw();
  const add = h('button', { disabled: hasBuilds, title: hasBuilds ? 'Steps cannot be added once the product has builds' : '', onclick: () => {
    rows.push({ partTypeId: null, label: '', groupBy: null, sortOrder: Math.max(0, ...rows.map((r) => r.sortOrder)) + 1 });
    draw();
  } }, '＋ Add step');
  const save = async () => {
    const steps = rows.map((s) => ({ partTypeId: s.partTypeId, label: s.label, groupBy: s.groupBy || null, sortOrder: s.sortOrder }));
    if (await attempt(() => api('PUT', `/products/${p.id}/steps`, { steps, updatedAt: p.updatedAt }), 'Steps saved')) productPage(p.id, 'steps');
  };
  return h('div', {},
    h('p', { class: 'muted' }, 'The configurator steps, in order. Each build picks one option per step. ',
      hasBuilds ? 'This product has builds, so steps can be renamed and reordered but not added; steps that builds use cannot be removed.' : ''),
    h('table', {}, h('thead', {}, h('tr', {}, ['Part type', 'Label', 'Group options by', 'Order', ''].map((t) => h('th', {}, t)))), body),
    h('div', { class: 'actions' }, add, h('button', { class: 'primary', onclick: save }, 'Save steps')),
  );
}

// ---------------------------------------------------------------- builds (variants)

async function buildsTab(product, state = { page: 1, q: '', status: '' }) {
  const host = document.getElementById('builds');
  if (!host) return;
  const params = new URLSearchParams({ page: state.page, pageSize: 50 });
  if (state.q) params.set('q', state.q);
  if (state.status) params.set('status', state.status);
  const data = await api('GET', `/products/${product.id}/variants?${params}`);
  const q = h('input', { type: 'search', placeholder: 'Search SKU', value: state.q });
  const status = h('select', {}, ['', 'active', 'inactive'].map((s) => h('option', { value: s, selected: s === state.status }, s || 'Any status')));
  const apply = () => buildsTab(product, { page: 1, q: q.value.trim(), status: status.value });
  q.onkeydown = (e) => e.key === 'Enter' && apply();
  status.onchange = apply;
  const generator = h('div');
  host.replaceChildren(
    h('div', { class: 'bar' }, q, status, h('span', { class: 'grow' }),
      h('button', { onclick: async () => {
        const r = await attempt(() => api('POST', `/products/${product.id}/variants/recalculate`));
        if (r) toast(`Recalculated: ${r.variantCount} active builds, from ${r.fromPrice ?? '—'}, ${r.facetSets} filter sets`);
      } }, 'Recalculate'),
      h('button', { onclick: async () => generator.childElementCount ? generator.replaceChildren() : generator.replaceChildren(await generatorPanel(product)) }, 'Generate builds'),
      h('button', { class: 'primary', onclick: () => go(`#/products/${product.id}/builds/new`) }, 'Add build')),
    generator,
    data.items.length
      ? h('table', {},
          h('tr', {}, ['SKU', 'Selection', 'Price', 'Status', 'Default', 'Featured'].map((t, i) => h('th', { class: i === 2 ? 'num' : '' }, t))),
          data.items.map((v) => h('tr', { class: 'click', onclick: () => go(`#/builds/${v.id}`) },
            h('td', {}, h('code', {}, v.sku)),
            h('td', { class: 'muted mono' }, Object.values(v.selection ?? {}).join(' · ')),
            h('td', { class: 'num' }, v.effectivePrice, v.price === null ? h('span', { class: 'muted' }, ' (base)') : ''),
            h('td', {}, badge(v.status)), h('td', {}, v.isDefault ? '★' : ''), h('td', {}, v.isFeatured ? `#${v.plpRank}` : ''))))
      : h('div', { class: 'panel empty' }, 'No builds yet. Add one, or use Generate builds to create many at once.'),
    pager(data.meta, (page) => buildsTab(product, { ...state, page })),
  );
}

/** Every existing build's selection, as "<option>|<option>…" in step order, to mark combinations that already exist. */
async function existingCombinations(product) {
  const seen = new Set();
  for (let page = 1; ; page++) {
    const r = await api('GET', `/products/${product.id}/variants?pageSize=100&page=${page}`);
    for (const v of r.items) seen.add(product.steps.map((s) => v.selection?.[s.partType]).join('|'));
    if (page >= r.meta.totalPages) break;
  }
  return seen;
}

/**
 * Generate builds: tick options per step, preview every combination with a SKU from a template, untick what you don't
 * want, create them in one all-or-nothing call (max 500).
 */
async function generatorPanel(product) {
  if (!product.steps.length) return h('div', { class: 'panel' }, 'Set the product steps first.');
  const cat = await catalog(true);
  const pickers = product.steps.map((s) => {
    const group = checkGroup((cat.byType[s.partType] ?? []).filter((o) => o.active).map((o) => ({ value: o.key, label: o.label })));
    return { step: s, group };
  });
  const template = text(`${product.code.toUpperCase()}-${product.steps.map((s) => `{${s.partType}}`).join('-')}`);
  const preview = h('div');
  const codeOf = (key) => key.split('.').slice(1).join('.');
  const skuFor = (combo) =>
    product.steps.reduce((t, s, i) => t.replaceAll(`{${s.partType}}`, codeOf(combo[i])), template.value)
      .toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  const showPreview = async () => {
    const lists = pickers.map((p) => p.group.get());
    const empty = pickers.filter((_, i) => !lists[i].length).map((p) => p.step.label);
    if (empty.length) return toast(`Tick at least one option for: ${empty.join(', ')}`, null, true);
    const combos = lists.reduce((acc, list) => acc.flatMap((c) => list.map((k) => [...c, k])), [[]]);
    if (combos.length > 500) return toast(`${combos.length} combinations; at most 500 at a time. Tick fewer options.`, null, true);
    const existing = await existingCombinations(product);
    const rows = combos.map((combo) => {
      const exists = existing.has(combo.join('|'));
      return { combo, exists, include: h('input', { type: 'checkbox', checked: !exists, disabled: exists }), sku: text(skuFor(combo), { disabled: exists }), note: h('td', { class: 'muted' }, exists ? 'already a build' : '') };
    });
    const create = async () => {
      const chosen = rows.filter((r) => r.include.checked);
      if (!chosen.length) return toast('Nothing ticked', null, true);
      rows.forEach((r) => { r.note.textContent = r.exists ? 'already a build' : ''; r.note.parentElement.classList.remove('error'); });
      try {
        const res = await api('POST', `/products/${product.id}/variants/bulk`, {
          variants: chosen.map((r) => ({ sku: r.sku.value.trim(), selection: Object.fromEntries(product.steps.map((s, i) => [s.partType, r.combo[i]])) })),
        });
        toast(`${res.created} builds created; ${res.variantCount} active, from ${res.fromPrice ?? '—'}`);
        productPage(product.id, 'builds').then((p) => p && buildsTab(p));
      } catch (e) {
        for (const d of e.details ?? []) {
          const row = chosen[d.index];
          if (!row) continue;
          row.note.textContent = [row.note.textContent, d.message].filter(Boolean).join('; ');
          row.note.parentElement.classList.add('error');
        }
        toast(`${e.message} (${e.code})`, e.code === 'BULK_INVALID' ? null : e.details, true);
      }
    };
    const fresh = rows.filter((r) => !r.exists).length;
    preview.replaceChildren(
      h('p', {}, `${combos.length} combinations, ${fresh} new. Untick any you don't want, and adjust SKUs if needed.`),
      h('table', {},
        h('tr', {}, h('th', {}, ''), h('th', {}, 'SKU'), product.steps.map((s) => h('th', {}, s.label)), h('th', {}, '')),
        rows.map((r) => h('tr', {}, h('td', {}, r.include), h('td', {}, r.sku), r.combo.map((k) => h('td', { class: 'mono muted' }, codeOf(k))), r.note))),
      h('div', { class: 'actions' }, h('button', { class: 'primary', disabled: !fresh, onclick: create }, 'Create ticked builds')),
    );
  };

  return h('div', { class: 'panel' },
    h('h2', {}, 'Generate builds'),
    h('p', { class: 'muted' }, 'Tick the options to combine for each step. Every combination becomes one build; you can untick combinations before creating them. Builds get the base price and are active; edit any of them afterwards.'),
    pickers.map(({ step, group }) => h('fieldset', { class: 'section' },
      h('legend', {}, step.label, ' ',
        h('button', { class: 'small', type: 'button', onclick: () => group.setAll(true) }, 'All'), ' ',
        h('button', { class: 'small', type: 'button', onclick: () => group.setAll(false) }, 'None')),
      group.el.childElementCount ? group.el : h('span', { class: 'muted' }, 'No active options for this part type yet.'))),
    h('div', { class: 'form' }, field('SKU template', template, `${product.steps.map((s) => `{${s.partType}}`).join(', ')} become the option codes in capitals, e.g. BLUE-STEEL`, 'wide')),
    h('div', { class: 'actions' }, h('button', { onclick: showPreview }, 'Preview combinations')),
    preview,
  );
}

async function buildPage(productId, buildId) {
  const isNew = buildId === 'new';
  const v = isNew ? null : await api('GET', `/variants/${buildId}`);
  const pid = isNew ? productId : v.productId;
  const [product, cat] = await Promise.all([api('GET', `/products/${pid}`), catalog()]);
  const cur = v ?? { selection: {}, price: null, status: 'active', isDefault: false, isFeatured: false, plpRank: null, cardTitle: null, media: {}, source: null };
  const sku = text(v?.sku, { disabled: !isNew, placeholder: 'e.g. AMT-MS-CS-BKS-BAR' });
  const selects = product.steps.map((s) => [s.partType, h('select', {},
    h('option', { value: '' }, 'Choose…'),
    (cat.byType[s.partType] ?? []).map((o) => h('option', { value: o.key, selected: cur.selection[s.partType] === o.key, disabled: !o.active && cur.selection[s.partType] !== o.key }, o.label)))]);
  const price = text(cur.price, { placeholder: `${product.basePrice} (base price)` });
  const status = h('select', {}, ['active', 'inactive'].map((s) => h('option', { value: s, selected: s === cur.status }, s)));
  const isDefault = h('input', { type: 'checkbox', checked: cur.isDefault });
  const isFeatured = h('input', { type: 'checkbox', checked: cur.isFeatured });
  const plpRank = h('input', { type: 'number', min: 0, value: cur.plpRank ?? '' });
  const cardTitle = text(cur.cardTitle, { placeholder: 'e.g. AMATUS AB376' });
  const media = Object.fromEntries(['front', 'side', 'back', 'thumbnail'].map((k) => [k, text(cur.media?.[k], { placeholder: 'image URL' })]));
  const sheet = text(cur.source?.sheet, { placeholder: 'e.g. Visual - steel case' });
  const column = text(cur.source?.column, { placeholder: 'e.g. AP' });
  const fillMedia = h('button', { class: 'small', type: 'button', onclick: () => {
    const pattern = product.media?.renderPattern;
    const code = sku.value.trim();
    if (!pattern || !code) return toast('Needs a SKU and the product\'s build render pattern (Details → Images)', null, true);
    for (const view of ['front', 'side', 'back']) media[view].value = pattern.replace('{sku}', code).replace('{view}', view);
  } }, 'Fill from render pattern');

  const save = async () => {
    const body = {
      selection: Object.fromEntries(selects.filter(([, el]) => el.value).map(([type, el]) => [type, el.value])),
      price: price.value.trim() || null, status: status.value, isDefault: isDefault.checked, isFeatured: isFeatured.checked,
      plpRank: plpRank.value === '' ? null : Number(plpRank.value), cardTitle: cardTitle.value.trim() || null,
      media: clean(Object.fromEntries(Object.entries(media).map(([k, el]) => [k, val(el)]))),
      source: val(sheet) ? { sheet: val(sheet), column: val(column) ?? null } : null,
    };
    const saved = await attempt(
      () => (isNew ? api('POST', `/products/${pid}/variants`, { sku: sku.value.trim(), ...body }) : api('PATCH', `/variants/${v.id}`, { ...body, updatedAt: v.updatedAt })),
      isNew ? 'Build created' : 'Saved',
    );
    if (!saved) return;
    if (isNew) go(`#/builds/${saved.id}`);
    else buildPage(pid, saved.id);
  };
  render(
    h('div', { class: 'crumbs' }, h('a', { href: '#/products' }, 'Products'), ' / ', h('a', { href: `#/products/${pid}/builds` }, product.code), ' / ', isNew ? 'New build' : v.sku),
    h('div', { class: 'bar' }, h('h1', {}, isNew ? 'New build' : v.sku), isNew ? null : badge(v.status), h('span', { class: 'grow' }),
      isNew ? null : h('button', { class: 'danger', onclick: async () => {
        if (!confirm(`Delete build ${v.sku}?`)) return;
        if (await attempt(() => api('DELETE', `/variants/${v.id}`), 'Deleted')) go(`#/products/${pid}/builds`);
      } }, 'Delete')),
    product.steps.length ? null : h('div', { class: 'panel' }, 'This product has no steps yet. ', h('a', { href: `#/products/${pid}/steps` }, 'Set its steps first.')),
    h('div', { class: 'panel' },
      section('Build',
        field('SKU', sku, isNew ? 'Upper case and hyphens; cannot change later' : 'Cannot change'),
        field('Own price', price, 'Empty = the product base price'), field('Status', status)),
      section('Options', selects.map(([type, el]) => field(product.steps.find((s) => s.partType === type).label, el))),
      section('Listing',
        h('label', { class: 'check' }, isDefault, ' Default build (shown first on the product page)'),
        h('label', { class: 'check' }, isFeatured, ' Featured on the listing page'),
        field('Listing rank', plpRank, 'Needed when featured'), field('Card title', cardTitle)),
      section('Images', field('Front', media.front), field('Side', media.side), field('Back', media.back), field('Thumbnail', media.thumbnail), h('div', { class: 'check' }, fillMedia)),
      section('Source (optional)', field('Matrix sheet', sheet), field('Column', column)),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: save }, isNew ? 'Create build' : 'Save changes')),
      isNew ? null : h('p', { class: 'muted' }, `Combination key ${v.combinationKey} · updated ${fmtDate(v.updatedAt)}`),
    ),
  );
}

// ---------------------------------------------------------------- parts & options

async function partsList(state = { page: 1, q: '', partType: '', isActive: '' }) {
  const types = await partTypes();
  const params = new URLSearchParams({ page: state.page, pageSize: 50 });
  for (const k of ['q', 'partType', 'isActive']) if (state[k]) params.set(k, state[k]);
  const data = await api('GET', `/parts?${params}`);
  const q = h('input', { type: 'search', placeholder: 'Search code or name', value: state.q });
  const type = h('select', {}, h('option', { value: '' }, 'All part types'), types.map((t) => h('option', { value: t.code, selected: t.code === state.partType }, t.name)));
  const active = h('select', {}, [['', 'Active or not'], ['true', 'Active'], ['false', 'Inactive']].map(([v, l]) => h('option', { value: v, selected: v === state.isActive }, l)));
  const apply = () => partsList({ page: 1, q: q.value.trim(), partType: type.value, isActive: active.value });
  q.onkeydown = (e) => e.key === 'Enter' && apply();
  type.onchange = apply;
  active.onchange = apply;
  render(
    h('div', { class: 'bar' }, h('h1', {}, 'Parts & options'), h('span', { class: 'grow' }), q, type, active, h('button', { class: 'primary', onclick: () => go('#/parts/new') }, 'New part')),
    data.items.length
      ? h('table', {},
          h('tr', {}, ['Part type', 'Code', 'Name', 'Options', 'Status'].map((t, i) => h('th', { class: i === 3 ? 'num' : '' }, t))),
          data.items.map((p) => h('tr', { class: 'click', onclick: () => go(`#/parts/${p.id}`) },
            h('td', {}, p.partType), h('td', {}, h('code', {}, p.code)), h('td', {}, p.name),
            h('td', { class: 'num' }, p.valueCount), h('td', {}, badge(p.isActive ? 'active' : 'inactive')))))
      : h('div', { class: 'panel empty' }, 'No parts match.'),
    pager(data.meta, (page) => partsList({ ...state, page })),
  );
}

async function partPage(id) {
  const isNew = id === 'new';
  const [types, part, cat] = await Promise.all([partTypes(), isNew ? null : api('GET', `/parts/${id}`), catalog()]);
  const type = h('select', { disabled: !isNew }, h('option', { value: '' }, 'Choose…'), types.map((t) => h('option', { value: t.id, selected: part?.partTypeId === t.id }, t.name)));
  const code = text(part?.code, { disabled: !isNew, placeholder: 'e.g. apex-dial' });
  const name = text(part?.name);
  const description = text(part?.description);
  const sortOrder = h('input', { type: 'number', min: 0, value: part?.sortOrder ?? 0 });
  const isActive = h('input', { type: 'checkbox', checked: part ? part.isActive : true });
  const save = async () => {
    const body = { name: name.value.trim(), description: description.value.trim() || null, sortOrder: Number(sortOrder.value), isActive: isActive.checked };
    const saved = await attempt(() => (isNew
      ? api('POST', '/parts', { partTypeId: Number(type.value), code: code.value.trim(), ...body })
      : api('PATCH', `/parts/${id}`, { ...body, updatedAt: part.updatedAt })), isNew ? 'Part created' : 'Saved');
    if (!saved) return;
    forgetCatalog();
    if (isNew) go(`#/parts/${saved.id}`);
    else partPage(id);
  };
  render(
    h('div', { class: 'crumbs' }, h('a', { href: '#/parts' }, 'Parts'), ' / ', isNew ? 'New' : part.code),
    h('div', { class: 'bar' }, h('h1', {}, isNew ? 'New part' : part.name), h('span', { class: 'grow' }),
      isNew ? null : h('button', { class: 'danger', onclick: async () => {
        if (!confirm(`Delete ${part.code} and its ${part.values.length} options?`)) return;
        if (await attempt(() => api('DELETE', `/parts/${id}`), 'Deleted')) { forgetCatalog(); go('#/parts'); }
      } }, 'Delete')),
    h('div', { class: 'panel' },
      h('div', { class: 'form' },
        field('Part type', type, isNew ? '' : 'Cannot change'), field('Code', code, isNew ? 'Lower case and hyphens; cannot change later' : 'Cannot change'),
        field('Name', name), field('Description', description), field('Order', sortOrder),
        h('label', { class: 'check' }, isActive, ' Active (inactive parts cannot be picked for new builds)')),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: save }, isNew ? 'Create part' : 'Save changes')),
    ),
    isNew ? null : optionsEditor(part, cat),
  );
}

function optionsEditor(part, cat) {
  // attributes this part type's options use, else what any option uses
  const known = Object.fromEntries(Object.entries({ ...cat.allAttrs, ...(cat.attrs[part.partType] ?? {}) }).map(([k, set]) => [k, [...set]]));
  const formHost = h('div');
  const openForm = (value) => {
    const isNew = !value;
    const f = {
      code: text(value?.code, { disabled: !isNew, placeholder: 'e.g. blue-steel' }),
      label: text(value?.label, { placeholder: 'e.g. Blue dial, steel indexes' }),
      displayName: text(value?.displayName, { placeholder: 'e.g. Blue dial steel single' }),
      description: text(value?.description),
      swatchUrl: text(value?.swatchUrl, { placeholder: 'image URL' }),
      sortOrder: h('input', { type: 'number', min: 0, value: value?.sortOrder ?? part.values.length + 1 }),
      isActive: h('input', { type: 'checkbox', checked: value ? value.isActive : true }),
      attributes: attributesEditor(value?.attributes ?? {}, known),
    };
    const save = async () => {
      const body = {
        label: f.label.value.trim(), displayName: f.displayName.value.trim(), description: f.description.value.trim() || null,
        swatchUrl: f.swatchUrl.value.trim() || null, sortOrder: Number(f.sortOrder.value), isActive: f.isActive.checked,
        attributes: f.attributes.get(),
      };
      const saved = await attempt(
        () => (isNew ? api('POST', `/parts/${part.id}/values`, { code: f.code.value.trim(), ...body }) : api('PATCH', `/parts/${part.id}/values/${value.id}`, { ...body, updatedAt: value.updatedAt })),
        isNew ? 'Option added' : 'Option saved',
      );
      if (saved) { forgetCatalog(); partPage(part.id); }
    };
    formHost.replaceChildren(h('div', { class: 'panel' },
      h('h2', {}, isNew ? 'New option' : `Edit ${value.key}`),
      h('div', { class: 'form' },
        field('Code', f.code, isNew ? 'Lower case and hyphens; cannot change later' : 'Cannot change'), field('Label', f.label), field('Display name', f.displayName, 'Short name on cards'),
        field('Description', f.description), field('Swatch image', f.swatchUrl), field('Order', f.sortOrder),
        h('label', { class: 'check' }, f.isActive, ' Active'),
        field('Attributes', f.attributes, 'Facts the listing filters use, e.g. colour = blue, metal = steel, material = leather. Changing them refreshes the filters of products that use this option.', 'wide')),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: save }, isNew ? 'Add option' : 'Save option'), h('button', { onclick: () => formHost.replaceChildren() }, 'Cancel'))));
    formHost.scrollIntoView?.({ behavior: 'smooth' });
  };
  return h('div', {},
    h('div', { class: 'bar' }, h('h2', {}, `Options (${part.values.length})`), h('span', { class: 'grow' }), h('button', { onclick: () => openForm(null) }, '＋ Add option')),
    part.values.length
      ? h('table', {},
          h('tr', {}, ['Key', 'Label', 'Display name', 'Attributes', 'Builds', 'Status', ''].map((t, i) => h('th', { class: i === 4 ? 'num' : '' }, t))),
          part.values.map((v) => h('tr', {},
            h('td', {}, h('code', {}, v.key)), h('td', {}, v.label), h('td', {}, v.displayName),
            h('td', { class: 'muted' }, Object.entries(v.attributes).map(([k, x]) => `${k}: ${x}`).join(', ')),
            h('td', { class: 'num' }, v.buildCount), h('td', {}, badge(v.isActive ? 'active' : 'inactive')),
            h('td', {}, h('button', { class: 'small', onclick: () => openForm(v) }, 'Edit'), ' ',
              h('button', { class: 'small danger', disabled: v.buildCount > 0, title: v.buildCount ? 'Builds use it; make it inactive instead' : '', onclick: async () => {
                if (confirm(`Delete option ${v.key}?`) && (await attempt(() => api('DELETE', `/parts/${part.id}/values/${v.id}`), 'Option deleted'))) { forgetCatalog(); partPage(part.id); }
              } }, 'Delete')))))
      : h('div', { class: 'panel empty' }, 'No options yet.'),
    formHost,
  );
}

// ---------------------------------------------------------------- part types

async function partTypesPage() {
  const types = await partTypes(true);
  const code = text('', { placeholder: 'code, e.g. crown' });
  const name = text('', { placeholder: 'Name' });
  const order = h('input', { type: 'number', min: 0, value: types.length + 1 });
  render(
    h('div', { class: 'bar' }, h('h1', {}, 'Part types')),
    h('p', { class: 'muted' }, 'The slots a watch is configured by. A product picks some of them as its steps.'),
    h('table', {},
      h('tr', {}, ['Code', 'Name', 'Order', 'Parts', ''].map((t, i) => h('th', { class: i === 3 ? 'num' : '' }, t))),
      types.map((t) => {
        const n = text(t.name);
        const o = h('input', { type: 'number', min: 0, value: t.sortOrder });
        return h('tr', {},
          h('td', {}, h('code', {}, t.code)), h('td', {}, n), h('td', {}, o), h('td', { class: 'num' }, t.partCount),
          h('td', {},
            h('button', { class: 'small', onclick: async () => (await attempt(() => api('PATCH', `/part-types/${t.id}`, { name: n.value.trim(), sortOrder: Number(o.value), updatedAt: t.updatedAt }), 'Saved')) && partTypesPage() }, 'Save'), ' ',
            h('button', { class: 'small danger', onclick: async () => confirm(`Delete part type ${t.code}?`) && (await attempt(() => api('DELETE', `/part-types/${t.id}`), 'Deleted')) && partTypesPage() }, 'Delete')));
      }),
      h('tr', {}, h('td', {}, code), h('td', {}, name), h('td', {}, order), h('td'),
        h('td', {}, h('button', { class: 'small primary', onclick: async () => (await attempt(() => api('POST', '/part-types', { code: code.value.trim(), name: name.value.trim(), sortOrder: Number(order.value) }), 'Part type added')) && partTypesPage() }, 'Add'))),
    ),
  );
}

// ---------------------------------------------------------------- router

const routes = [
  [/^#\/products$/, () => productsList()],
  [/^#\/products\/new$/, () => productPage('new')],
  [/^#\/products\/(\d+)\/builds\/new$/, (m) => buildPage(Number(m[1]), 'new')],
  [/^#\/products\/(\d+)(?:\/(details|steps|builds))?$/, async (m) => {
    const p = await productPage(Number(m[1]), m[2] ?? 'details');
    if (m[2] === 'builds' && p) await buildsTab(p);
  }],
  [/^#\/builds\/(\d+)$/, (m) => buildPage(null, Number(m[1]))],
  [/^#\/parts$/, () => partsList()],
  [/^#\/parts\/(new|\d+)$/, (m) => partPage(m[1] === 'new' ? 'new' : Number(m[1]))],
  [/^#\/part-types$/, () => partTypesPage()],
];

async function route() {
  const hash = location.hash || '#/products';
  for (const a of document.querySelectorAll('[data-nav]')) a.classList.toggle('active', hash.startsWith(`#/${a.dataset.nav}`) && !(a.dataset.nav === 'parts' && hash.startsWith('#/part-types')));
  const match = routes.map(([re, fn]) => [hash.match(re), fn]).find(([m]) => m);
  if (!match) return go('#/products');
  render(h('div', { class: 'empty' }, 'Loading…'));
  try {
    await match[1](match[0]);
  } catch (e) {
    render(h('div', { class: 'panel' }, h('h1', {}, e.code === 'NOT_FOUND' ? 'Not found' : 'Something went wrong'), h('p', {}, e.message), h('a', { href: '#/products' }, 'Back to products')));
  }
}

window.addEventListener('hashchange', route);
route();
