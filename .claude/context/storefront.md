# Storefront API (Phase 5) — implementation notes

Spec: `api-design.md` §2. Code: `src/modules/catalog/storefront/`. Swagger: `/api/docs` (tag `storefront`).

| File | Role |
|---|---|
| `storefront.controller.ts` | S1–S7 routes. `products/filters` is declared before `products/:slug` |
| `storefront.service.ts` | Maps rows to the response shapes; 404 / 422 rules |
| `storefront.repository.ts` | All storefront SQL (plain SQL through the TypeORM DataSource) |
| `listing-query.ts` | Parses the S1/S2 query string, incl. `attr[partType.attribute]=a,b` |
| `configurator.ts` | S5 logic: available options per step, matching builds, resolved build |
| `engraving.ts` | S7 engraving rules |
| `money.ts` | Decimal-string money; exact addition in integer cents |
| `designs.controller.ts`, `designs.service.ts` | S8–S9 saved designs (share links), plain SQL through `SqlDb`; table `designs` (migration `1797316800000-CreateDesigns`) |
| `storefront-cache.interceptor.ts` | `Cache-Control` and a weak ETag over the payload; Express answers 304 |

## Behaviour worth knowing (ADR-017)
- **Visibility:** a product shows only when `status = active` **and** it has at least one active build (`variant_count > 0`). Otherwise S1 leaves it out and S4/S5/S7 answer 404.
- **Card build:** cards and the PDP use the default build if it is active, otherwise the cheapest active build.
- **Card specs:** `plp.cardSpecs` labels match a part type name (Dial, Strap, Case) or a `details.specs` key (Movement → `movement`).
- **Filters (S1/S2):**
  - One facet-set row has to satisfy every filter (ADR-013/014).
  - S2 counts ignore their own filter but apply the others and the price range. A selected value stays listed with count 0.
  - The price range ignores the price filters, so the slider bounds stay put.
  - Value labels come from `FACET_VALUE_LABELS` (e.g. `yg-pvd` → "Yellow gold PVD"); others are made from the code (`off-white` → "Off white").
- **Query parsing:** Express 5's simple parser keeps `attr[dial.colour]` as a literal key. The parser also accepts the qs form and repeated parameters. Unknown parameters are 400 `VALIDATION_FAILED`, listing every bad field.
- **Configurator (S5):**
  - An empty pick (`?dial=`) counts as no pick.
  - An option that exists but no active build uses is `INVALID_SELECTION`, the same as an unknown key.
- **Quote (S7):**
  - The engraving surcharge is charged once per watch when at least one location is engraved.
  - The lead time switches to `engravedLeadTimeWeeks` in that case.
  - Length counts characters as people see them (an emoji is 1).
- **Caching:**
  - The ETag is a hash of the payload, not of the envelope (the timestamp and correlation id change on every call).
  - POST and error responses get no cache headers.

## Tests
- `*.spec.ts` (unit, no server):
  - Money, query parsing, configurator (on the real Amatus matrix) and engraving.
  - `storefront.service.spec.ts` runs every SQL query on PGlite with the migration and the seed.
  - `designs.service.spec.ts`: save and read back, engraving refused, wrong product, inactive build, deleted build.
- `test/storefront.e2e-spec.ts`: every endpoint over HTTP against the `.env` database. Covers envelope, headers, 304, 400/404/422 bodies. Needs `npm run seed:amatus`. It marks one build featured during the run and resets it afterwards.
- `test/designs.e2e-spec.ts`: S8–S9 over HTTP; deletes the designs it makes. Needs Amatus active.

## Measured (local Postgres, Amatus only, warm)
S1 with a filter about 29 ms, S4 about 26 ms, S5 about 16 ms end-to-end over HTTP. Scale timings for 1,000 products are a Phase 6 task.
