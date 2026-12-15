# watches-backend — Phase 3 API design

Status: **approved 2026-12-14** (storefront built in Phase 5, see `storefront.md`; admin API + screen built 2026-12-15, see `admin.md`, ADR-018) · builds on `db/schema.sql` (Phase 2, approved) and `decisions.md`.

## 1. Conventions

| Topic | Rule |
|---|---|
| Base path | `/api/v1`. Storefront (public reads) at `/api/v1/...`; catalogue management at `/api/v1/admin/...` (open in the MVP, ADR-003; one guard later). |
| Format | JSON, `camelCase` fields. Unknown request fields are rejected (`whitelist` + `forbidNonWhitelisted`). |
| Envelope | Success `{ success: true, data, meta?, correlationId, timestamp }`. Error `{ success: false, error: { code, message, details? }, correlationId, timestamp, path }`. Same shape as pim-be. `X-Correlation-Id` accepted or generated. |
| Ids | Integer ids appear only in admin routes. Storefront addresses products by `slug`, builds by `sku`, options by **option key** `"<partCode>.<valueCode>"` (e.g. `apex-dial.blue-steel`), which is stable across environments. |
| Money | `{ "amount": "1800.00", "currency": "GBP" }`. Amount is a decimal string, never a float. |
| Pagination | `page` (from 1) and `pageSize` (default 24, max 60 storefront / 100 admin). `meta: { page, pageSize, total, totalPages }`. |
| Visibility | Storefront shows only `status = active` products and variants; anything else is 404. |
| Caching | Storefront GETs: `Cache-Control: public, max-age=60, stale-while-revalidate=300` and a weak `ETag`; `304` on `If-None-Match`. |
| Concurrency | Admin `PATCH`/`PUT` bodies carry `updatedAt` as last read; a mismatch is `409 CONCURRENT_UPDATE`. Uses the existing `updated_at` column, no schema change. |
| Docs | OpenAPI 3 generated from the Nest decorators at `/api/docs`; `GET /health` for liveness + DB check. |

## 2. Storefront endpoints (9)

| # | Method + path | Page | Purpose |
|---|---|---|---|
| S1 | `GET /api/v1/products` | PLP | Paged product cards with filters and sort |
| S2 | `GET /api/v1/products/filters` | PLP | Filter values with product counts ("Blue (412)") |
| S3 | `GET /api/v1/featured-variants` | PLP | Featured builds as extra cards (AB376, AB465, AB792, AB638) |
| S4 | `GET /api/v1/products/{slug}` | PDP | Page shell: product, steps with their options, engraving rules, default build |
| S5 | `GET /api/v1/products/{slug}/configurator?dial=…&case=…` | PDP | After each pick: options still possible per step; the build once every step is picked |
| S6 | `GET /api/v1/variants/{sku}` | PDP | One build by SKU (shared link, reload with a preselection) |
| S7 | `POST /api/v1/products/{slug}/quote` | PDP | Total and lead time for a build plus engraving; validates the engraving |
| S8 | `POST /api/v1/products/{slug}/designs` | PDP | Save a build plus engraving as a design (share link); returns its code (ADR-019) |
| S9 | `GET /api/v1/designs/{code}` | Shared-design page | A saved design by its code: the build and its engraving |

### S1 · `GET /api/v1/products`
Query: `page`, `pageSize`, `sort` = `rank` (default) · `price_asc` · `price_desc` · `newest`, `minPrice`, `maxPrice`, and filters `attr[<partType>.<attribute>]=v1,v2` from the allow-list `dial.colour`, `case.metal`, `strap.material` (extendable by config).
Semantics: OR inside one filter, AND across filters, and **one build must satisfy all filters together** (blue dial + gold case matches only if a blue-dial gold-case build exists). Price filters use `fromPrice`.
```json
{ "success": true,
  "data": [ { "slug": "amatus", "code": "amatus", "title": "Amatus",
      "fromPrice": { "amount": "1800.00", "currency": "GBP" }, "showFromPrice": true,
      "variantCount": 90, "badge": null,
      "cardImage": "/renders/amatus/AMT-MS-CS-BKS-BAR/front.webp",
      "cardSpecs": [ { "label": "Dial", "value": "Black dial steel single" }, { "label": "Strap", "value": "Metal bar" },
                     { "label": "Case", "value": "Steel matt" }, { "label": "Movement", "value": null } ],
      "defaultSku": "AMT-MS-CS-BKS-BAR" } ],
  "meta": { "page": 1, "pageSize": 24, "total": 1, "totalPages": 1 },
  "correlationId": "…", "timestamp": "2026-12-14T10:00:00Z" }
```
Implementation: the filters read `product_facet_sets` (schema amendment A1, §6), not `variant_parts`.
`cardSpecs` values come from the default build's options; specs not tied to a part (Movement) come from `details.specs`.

### S2 · `GET /api/v1/products/filters`
Same filter query as S1. Each filter's counts apply all *other* active filters (standard faceting).
```json
{ "data": { "filters": [
    { "key": "dial.colour", "label": "Dial colour",
      "values": [ { "value": "black", "label": "Black", "count": 412 }, { "value": "blue", "label": "Blue", "count": 398 } ] },
    { "key": "case.metal", "label": "Case", "values": [ … ] } ],
  "price": { "min": { "amount": "1500.00", "currency": "GBP" }, "max": { "amount": "2450.00", "currency": "GBP" } } } }
```

### S3 · `GET /api/v1/featured-variants?limit=12`
```json
{ "data": [ { "sku": "AMT-MS-FS-BLS-BAR", "title": "AMATUS AB376", "productSlug": "amatus",
              "price": { "amount": "1800.00", "currency": "GBP" }, "image": "/renders/amatus/AMT-MS-FS-BLS-BAR/front.webp",
              "summary": { "dial": "Blue dial steel single", "case": "Steel matt", "bezel": "Fluted steel", "strap": "Metal bar" } } ] }
```

### S4 · `GET /api/v1/products/{slug}`
```json
{ "data": {
  "slug": "amatus", "title": "Amatus", "price": { "amount": "1800.00", "currency": "GBP" },
  "seo": { "metaTitle": "…", "metaDescription": "…", "canonicalUrl": "/watches/amatus", "ogImage": null, "keywords": [] },
  "details": { "shortDescription": null, "description": null, "specs": { "movement": null, "diameterMm": null, "waterResistance": null },
               "warranty": null, "delivery": null },
  "media": { "gallery": [], "lifestyle": [] },
  "leadTimes": { "standardWeeks": 4, "engravedWeeks": 6 },
  "steps": [
    { "partType": "dial", "label": "Dial", "groupBy": "colour", "sortOrder": 1,
      "options": [ { "key": "apex-dial.blue-steel", "label": "Blue dial, steel indexes", "displayName": "Blue dial steel single",
                     "partName": "Apex Dial", "attributes": { "colour": "blue", "indexes": "steel" }, "swatchUrl": null, "sortOrder": 7 } ] },
    { "partType": "case", "label": "Case", "groupBy": null, "sortOrder": 2, "options": [ … ] } ],
  "engraving": { "surcharge": { "amount": "0.00", "currency": "GBP" },
    "fonts": [ { "code": "font-1", "label": "Font 1" }, { "code": "font-2", "label": "Font 2" } ],
    "locations": [ { "code": "dial", "label": "Dial", "maxChars": 10, "fonts": ["font-1","font-2"], "defaultFont": "font-1" } ] },
  "defaultVariant": { "sku": "AMT-MS-CS-BKS-BAR", "selection": { "dial": "apex-dial.black-steel", "case": "modus-case.matte-steel",
                      "bezel": "chamfered-bezel.chamfered-steel", "strap": "metal-bar-bracelet.steel-polished-steel-bars" },
                      "price": { "amount": "1800.00", "currency": "GBP" }, "media": { "front": "…", "side": "…", "back": "…" } } } }
```
Options per step are only those used by the product's active builds.

### S5 · `GET /api/v1/products/{slug}/configurator`
Query: one parameter per step, `?<partType>=<optionKey>` (any subset). GET so CDNs can cache each combination.
```json
{ "data": {
  "steps": [
    { "partType": "case",  "selected": "modus-case.matte-yg-pvd", "available": ["modus-case.matte-steel", "modus-case.matte-yg-pvd"] },
    { "partType": "bezel", "selected": null, "available": ["chamfered-bezel.chamfered-yg-pvd", "fluted-bezel.fluted-yg-pvd"] },
    { "partType": "dial",  "selected": null, "available": ["apex-dial.black-yg-pvd", "…5 gold-index dials"] },
    { "partType": "strap", "selected": null, "available": ["leather-strap.brown-gold-buckle", "leather-strap.black-gold-buckle"] } ],
  "complete": false, "matchingBuilds": 20, "variant": null } }
```
`available` for a step = options of builds that match every pick in the *other* steps, so the customer can always change a pick. When every step is picked: `complete: true` and `variant` = `{ sku, price, media, leadTimeWeeks }`, or `variant: null` with `matchingBuilds: 0` if that combination is not a real build (not an error).
Errors: `422 INVALID_SELECTION` for an unknown key, a key of the wrong part type, or a step the product doesn't have.

### S6 · `GET /api/v1/variants/{sku}`
```json
{ "data": { "sku": "AMT-MS-FS-BLS-BAR", "productSlug": "amatus", "selection": { "dial": "apex-dial.blue-steel", "…": "…" },
            "price": { "amount": "1800.00", "currency": "GBP" }, "media": { "front": "…", "side": "…", "back": "…" }, "leadTimeWeeks": 4 } }
```

### S7 · `POST /api/v1/products/{slug}/quote`
```json
// request
{ "sku": "AMT-MS-FS-BLS-BAR",
  "engravings": [ { "location": "dial", "font": "font-2", "text": "AMATUS" }, { "location": "back", "text": "For J, 2026" } ] }
// 200
{ "data": { "sku": "AMT-MS-FS-BLS-BAR",
  "lines": [ { "label": "Watch", "amount": "1800.00" }, { "label": "Engraving", "amount": "0.00" } ],
  "total": { "amount": "1800.00", "currency": "GBP" }, "leadTimeWeeks": 6,
  "engravings": [ { "location": "dial", "font": "font-2", "text": "AMATUS" }, { "location": "back", "font": "font-1", "text": "For J, 2026" } ] } }
```
A missing font gets the location's `defaultFont`. Text is trimmed; empty text means no engraving at that location.
Errors: `422 ENGRAVING_INVALID` with `details: [{ location, reason: TEXT_TOO_LONG | FONT_NOT_ALLOWED | CHARSET | UNKNOWN_LOCATION | DUPLICATE_LOCATION, … }]`; `404 NOT_FOUND` for an unknown or inactive SKU; `422 INVALID_SELECTION` if the SKU belongs to another product. The quote is computed, never stored (no cart yet).

### S8 · `POST /api/v1/products/{slug}/designs` (added 2026-12-15, ADR-019)
Same body and the same checks as S7: the build must be an active build of a visible product, and the engraving must pass the S7 rules.
```json
// request
{ "sku": "AMT-MS-CS-BKS-BAR", "engravings": [ { "location": "back", "text": "J & M" } ] }
// 201
{ "data": { "code": "8F3K2QXA", "productSlug": "amatus", "sku": "AMT-MS-CS-BKS-BAR",
  "engravings": [ { "location": "back", "font": "font-1", "text": "J & M" } ],
  "available": true, "createdAt": "2026-12-15T10:21:49.005Z" } }
```
Errors as S7: 404 (product or build), 422 `INVALID_SELECTION`, 422 `ENGRAVING_INVALID`, 400 for a malformed body. Limited to 30 saves per minute per client. Each save gets a new code; designs never change.

### S9 · `GET /api/v1/designs/{code}`
Returns the S8 shape. `available` is false once the build is inactive: the link still opens, but that build is no longer on sale. 404 for an unknown or malformed code, and once the product is hidden or the build deleted. Cached like the other storefront GETs.
The share URL itself (`/watches/<slug>/d/<code>`) is built by the frontend.

## 3. Admin endpoints (27)

All under `/api/v1/admin`. Responses return the full resource with integer `id`, `createdAt`, `updatedAt`.

| Resource | Endpoints |
|---|---|
| Part types (4) | `GET /part-types` · `POST /part-types` · `PATCH /part-types/{id}` · `DELETE /part-types/{id}` |
| Parts (5) | `GET /parts?partType=&isActive=&q=&page=` · `GET /parts/{id}` (with values) · `POST /parts` · `PATCH /parts/{id}` · `DELETE /parts/{id}` |
| Part values (3) | `POST /parts/{id}/values` · `PATCH /parts/{id}/values/{valueId}` · `DELETE /parts/{id}/values/{valueId}` |
| Products (8) | `GET /products?status=&q=&page=` · `GET /products/{id}` · `POST /products` · `PATCH /products/{id}` · `PUT /products/{id}/steps` · `POST /products/{id}/publish` · `POST /products/{id}/archive` · `DELETE /products/{id}` |
| Variants (7) | `GET /products/{id}/variants?status=&featured=&page=` · `POST /products/{id}/variants` · `POST /products/{id}/variants/bulk` · `GET /variants/{id}` · `PATCH /variants/{id}` · `DELETE /variants/{id}` · `POST /products/{id}/variants/recalculate` |

### Rules the service enforces (beyond the database)
- **Codes are immutable**: `code` of part types, parts, part values and products, and `sku`, cannot be sent in `PATCH` (400). A new code means a new row.
- **Part type of a part is immutable** (its values and builds depend on it).
- **Variant selection**: body `selection: { "<partType>": "<optionKey>" }` must name exactly one option for **every** step of the product (`422 INCOMPLETE_VARIANT` / `INVALID_SELECTION`). The service builds `combination_key` and writes the four `variant_parts` rows in one transaction.
- **Default build**: setting `isDefault: true` clears the previous default in the same transaction.
- **Derived price**: every variant write, delete, status change and `basePrice` change recomputes `fromPrice` and `variantCount` in the same transaction (ADR-008).
- **Bulk create** (`POST …/variants/bulk`, max 500 items): all or nothing; the error lists every failing item index with its reason. Used to load the 90 Amatus builds.
- **Steps** (`PUT /products/{id}/steps`): replaces the set; removing a step that builds use is `409 REFERENCE_IN_USE`; adding a step to a product with builds is `409 STEP_ADD_WITH_VARIANTS` (every build would lack that part).
- **Publish** (`draft|archived → active`): needs ≥ 1 step, ≥ 1 active build, a default build that is active, and `slug`, `title`, `basePrice`. Otherwise `409 PRODUCT_NOT_PUBLISHABLE` with the list of missing items. Sets `publishedAt` on first publish.
- **Delete product**: only `draft` or `archived`; deletes its steps and builds (cascade). Active products → `409 PRODUCT_ACTIVE`.
- **Delete part / value / part type in use**: `409 REFERENCE_IN_USE` with the SKUs or parts that use it (first 20 + total). Prefer `isActive: false` to hide.
- **jsonb fields** (`seo`, `details`, `media`, `plp`, `engraving`, variant `media`, `source`, value `attributes`) are validated against their DTO shapes; engraving `defaultFont` must be in `fonts`, location codes unique, `maxChars` 1–50.

### Example · `POST /api/v1/admin/products/{id}/variants`
```json
{ "sku": "AMT-MS-FS-BLS-BAR",
  "selection": { "case": "modus-case.matte-steel", "bezel": "fluted-bezel.fluted-steel",
                 "dial": "apex-dial.blue-steel", "strap": "metal-bar-bracelet.steel-polished-steel-bars" },
  "price": null, "isDefault": false, "isFeatured": true, "plpRank": 1, "cardTitle": "AMATUS AB376",
  "media": { "front": "/renders/amatus/AMT-MS-FS-BLS-BAR/front.webp", "side": "…", "back": "…" },
  "source": { "sheet": "Visual - steel case", "column": "AP" } }
```
`201` returns the variant with `id`, `selection`, `combinationKey`, `status: "active"`.

## 4. Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | DTO validation; `details: [{ field, message }]` |
| 404 | `NOT_FOUND` | Unknown id, slug or SKU, or not active on the storefront; `details: { resource }` |
| 409 | `DUPLICATE_VALUE` | Unique violation (code, slug, SKU, same combination twice); `details: { constraint, fields }` |
| 409 | `REFERENCE_IN_USE` | Delete or step removal while builds use it; `details: { usedBy: [...], total }` |
| 409 | `CONCURRENT_UPDATE` | `updatedAt` mismatch |
| 409 | `PRODUCT_NOT_PUBLISHABLE` | Publish preconditions; `details: { missing: [...] }` |
| 409 | `PRODUCT_ACTIVE` | Delete of an active product |
| 409 | `STEP_ADD_WITH_VARIANTS` | Adding a step to a product that has builds |
| 422 | `REFERENCE_NOT_FOUND` | FK to a missing row (e.g. unknown `partTypeId`) |
| 422 | `INVALID_SELECTION` | Unknown option key, wrong part type, or step not offered by the product |
| 422 | `INCOMPLETE_VARIANT` | Admin variant missing a step |
| 422 | `BULK_INVALID` | Bulk build creation: nothing saved; `details: [{ index, field, reason, message }]` (added in ADR-018) |
| 422 | `ENGRAVING_INVALID` | Quote engraving rules; per-location reasons |
| 422 | `CONSTRAINT_VIOLATION` | CHECK violation not caught by the DTO |
| 500 | `INTERNAL_ERROR` | Anything else; message hidden, correlation id logged |

Postgres errors are mapped centrally: 23505 → `DUPLICATE_VALUE`, 23503 → `REFERENCE_NOT_FOUND` (insert/update) or `REFERENCE_IN_USE` (delete), 23514 → `CONSTRAINT_VIOLATION`.

## 5. Design choices

| Choice | Alternative | Why |
|---|---|---|
| One configurator GET returns choices left **and** the resolved build | Separate "options" and "resolve" endpoints | One round trip per pick; the response tells the UI everything it redraws |
| GET with query per step | POST with a selection body | Cacheable at the CDN; the URL is shareable; at most 90 combinations per product |
| Option keys `partCode.valueCode` | Integer ids | Stable across environments and readable in URLs and analytics; ids stay internal (ADR-009) |
| Money as decimal string + currency | number | No float rounding; ready for more currencies |
| Offset pagination | Cursor | 1,000 products; page numbers match the PLP UI |
| Quote computed, not stored | Saved configuration | No cart in the MVP; a saved-design endpoint comes with cart |
| Filters allow-list by `partType.attribute` | Fixed `dialColour` params | New filters are config, not new code |

## 6. Schema amendment A1 · `product_facet_sets` (needs approval with this phase)

Testing S1/S2 at 1,000 products showed the Phase 2 schema answers combined filters and filter counts slowly, because both scan the 360,000 `variant_parts` rows. A derived table fixes it: one row per distinct combination of filter values among a product's active builds (about 13 per product), rebuilt by the service for one product in the same transaction as `from_price`. DDL at the end of `db/schema.sql`; test in `db/validate-facets.mjs`.

| Query (PGlite, 1,000 products, 80,004 active builds) | Through `variant_parts` | Through `product_facet_sets` |
|---|---|---|
| Combined filters, blue dial + gold case, 24 rows | 197–236 ms | 21–38 ms |
| Counts for one filter (`dial.colour`) | 1,096–1,160 ms | 26–107 ms |
| Same rows and counts | — | yes, compared in the test |
| Rebuild for one product after an edit | — | 21–35 ms |
