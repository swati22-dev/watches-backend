# Architecture decisions (ADR log)

Newest at the bottom. Each entry: decision, why, consequences. Add an entry whenever a decision changes how modules, data or contracts work. Status is **Accepted** or **Proposed** (awaiting the phase approval).

## ADR-001 · MVP scope: catalogue for PLP and PDP only (2026-12-11) · Accepted
Products, parts, variants and the configurator (choices left, resolve build, engraving rules). Out: cart, checkout, payment, users/auth, appointments, pre-order, stores, wishlist, finance, search, related products.
Why: the Figma flow ends at appointment / add to bag, and neither has backend screens yet. See `requirements.md`.

## ADR-002 · NestJS + TypeScript + PostgreSQL 16 + TypeORM (2026-12-11) · Accepted
User's choice of TypeORM over Prisma. `synchronize` is always false; every schema change is a reviewed migration. Tests: Jest with a real Postgres (Testcontainers). OpenAPI/Swagger, ESLint + Prettier, Docker Compose for local Postgres.

## ADR-003 · Open endpoints, no authentication in the MVP (2026-12-11) · Accepted
Write endpoints are grouped (admin routes) so a guard can be added later without changing paths. No deployment target until a repo exists.

## ADR-004 · Figma reference is the screen-flow Claude Doc (2026-12-11) · Accepted
Direct Figma access is prohibited. https://claude.ai/artifact/799AGtz3wzg3nxE2HCKLGF, summarised in `figma-screen-flow.md`.

## ADR-005 · Relational links, jsonb only for content read whole (2026-12-11) · Accepted 2026-12-14
Baseline: the user's 3-table schema (products, variants, parts) with options and variant composition in jsonb. Proposed: 8 tables (`part_types`, `parts`, `part_values`, `products`, `product_steps`, `variants`, `variant_parts`) and enums `product_status`, `variant_status`. jsonb stays for `seo`, `details`, `media`, `plp`, `engraving`, `variants.media`, `variants.source`, `part_values.attributes` (GIN). Shapes validated by DTOs on write; DB checks `jsonb_typeof = 'object'`.
Why: references inside jsonb have no FK; renaming a code silently breaks builds. Consequence: 4 `variant_parts` rows per variant (360k at 1,000 products).

## ADR-006 · Variant integrity through composite foreign keys, no triggers (2026-12-11) · Accepted 2026-12-14
`variant_parts (variant_id, product_id, part_type_id, part_value_id)`, PK `(variant_id, part_type_id)`, FKs `(variant_id, product_id) → variants`, `(product_id, part_type_id) → product_steps` (DEFERRABLE INITIALLY DEFERRED, so deleting a product can cascade), `(part_value_id, part_type_id) → part_values`. `part_values.part_type_id` is pinned by `(part_id, part_type_id) → parts`.
Why: the database rejects a wrong-type value, a type the product doesn't offer and deleting an option in use (8/8 checks in `db/validate-schema.mjs`). Consequence: "one value for every step" is checked by the service, not the DB.

## ADR-007 · Configurator logic in the service, not SQL functions (2026-12-11) · Accepted 2026-12-14
Choices left: load a product's active builds (≈90 rows) and filter in memory. Resolve: service builds `combination_key` (sorted `part_type_id:part_value_id` pairs joined by `|`) and looks it up on `UQ (product_id, combination_key)`.
Why: unit-testable TypeScript inside TypeORM; measured 2.6–5.0 ms load and 1.5–2.2 ms resolve on PGlite at 1,000 products.

## ADR-008 · Derived `from_price` and `variant_count` on products (2026-12-11) · Accepted 2026-12-14
Recomputed in the same transaction as any variant write or `base_price` change, by one service method.
Why: PLP sorts and filters by price straight off a partial index. Consequence: every write path must go through that method.

## ADR-009 · Integer identity primary keys; codes as UNIQUE columns (2026-12-14) · Accepted
Every table uses `integer GENERATED ALWAYS AS IDENTITY` (user decision at Phase 2 approval, replacing the proposed uuid ids), and every FK column is `integer`. Codes (`amatus`, `apex-dial`), slug and SKU are separate unique columns with format checks. `combination_key` is built from the integer ids.
Why: matches pim-be (its ADR-014). Consequences: ids exist only after insert (seeds use `RETURNING id`); ids are guessable, so public storefront URLs use slug and SKU, never ids; 2.1 billion rows per table is far above 90k variants.

## ADR-010 · Defaults for the Phase 1 open questions (2026-12-11) · Accepted 2026-12-14
Price £1,800 base with optional per-variant override, no per-option price, engraving `surcharge` 0. PLP filters: dial colour, case metal, strap material, price; sorts: rank, price, newest. AB376/AB465/AB792/AB638 are featured variants of Amatus. Seed script, no matrix import yet. Search and "You'll also love" deferred. Engraving locations may carry a `charset` pattern.

## ADR-011 · API conventions: envelope, money, ids, caching (2026-12-14) · Accepted 2026-12-14
`/api/v1` storefront and `/api/v1/admin` management. Envelope and error shape as pim-be (`{ success, data, meta?, correlationId, timestamp }`). Money is `{ amount: "1800.00", currency }`. Integer ids only in admin routes; the storefront uses slug, SKU and option keys `partCode.valueCode`. Storefront GETs are cacheable (max-age 60, SWR 300, ETag). Admin edits send `updatedAt`; mismatch → 409 `CONCURRENT_UPDATE`. Full spec: `api-design.md`.

## ADR-012 · One configurator GET for choices left and the resolved build (2026-12-14) · Accepted 2026-12-14
`GET /products/{slug}/configurator?<partType>=<optionKey>…` returns per step the options still possible (matching every pick in the other steps) and, when complete, the build or `null`. GET so each combination is CDN-cacheable and shareable.
Why: one round trip per pick. Consequence: a non-existent complete combination is `variant: null`, not an error.

## ADR-013 · Listing filters match one real build (2026-12-14) · Accepted 2026-12-14
`attr[partType.attribute]=v1,v2` from an allow-list; OR inside a filter, AND across filters, and all filters must hold for the same active build. Counts per filter value apply every other active filter. Price range uses `from_price`. Served from `product_facet_sets` (ADR-014).
Why: "blue dial + gold case" must not show a product that sells those only in different builds.

## ADR-014 · Derived `product_facet_sets` for listing filters (2026-12-14) · Accepted 2026-12-14 (amends Phase 2 schema)
One row per distinct combination of allow-listed filter values among a product's active builds (`facets` jsonb, `build_count`), ~13 per product. Rebuilt for one product by the service in the same transaction as `from_price` (ADR-008); a full rebuild is an admin/maintenance task.
Why: measured on PGlite at 1,000 products, combined filters went from 197–236 ms to 21–38 ms and filter counts from ~1.1 s to 26–107 ms, with identical results. Consequence: a second derived structure every write path must keep current; adding a filter to the allow-list needs a full rebuild.

## ADR-015 · Build schema + storefront API first; admin API deferred (2026-12-14) · Accepted
The user scoped Phases 4–5 to the schema and the 7 storefront endpoints (S1–S7). The 27 admin endpoints in `api-design.md` §3 stay as the agreed design but are not built yet.
Why: the PLP and PDP are the first deliverable. Consequence: catalogue data comes from migrations and seeds (`npm run seed:amatus`) until the admin API exists. `refreshDerived` is already written so admin writes can call it later.

## ADR-016 · Toolchain and layout mirror pim-be (2026-12-14) · Accepted
Same versions and setup as `../pim-be`: NestJS 12, TypeORM 1.x, ESM (`.js` import suffixes, `module: nodenext`), TypeScript 6, **Vitest** (not Jest as Phase 1 assumed), oxlint + prettier, nestjs-pino, helmet, compression, throttler, terminus, Swagger at `/api/docs`. Health is version-neutral at `/api/health/live` and `/api/health/ready` (not `/health`). Unit tests run the real migration on PGlite, so `npm test` needs no database server.
Why: one way of working across the team's backends. Consequence: entity relations use `Relation<T>` types to survive ESM import cycles.

## ADR-017 · Storefront behaviour settled while building S1–S7 (2026-12-14) · Proposed
- **Visibility:** a product is visible only when active and with at least one active build; otherwise it is hidden from S1 and 404 elsewhere.
- **Card / PDP default build:** the default build if active, else the cheapest active build.
- **Filter counts:** S2 counts apply the other filters and the price range, and keep selected values at 0. The price range ignores the price filters.
- **Configurator:** an option no active build uses is `INVALID_SELECTION`; an empty pick means no pick.
- **Engraving:** the surcharge is charged once per watch if any location is engraved; length is counted in graphemes.
- **ETag:** hashed over the payload, not the envelope; no cache headers on POST or errors.

Why: the spec left these open, and each choice keeps the storefront from offering something that cannot be bought. Consequence: Phase 6 should confirm them with the business; each is one place in `storefront.service.ts` / `storefront.repository.ts`.

## ADR-018 · Admin API and a simple admin screen now in scope; still open (2026-12-15) · Accepted
The user asked for an admin screen and APIs for products, variants and parts (supersedes the deferral in ADR-015). Built as designed in `api-design.md` §3 (27 endpoints under `/api/v1/admin`) plus a screen of plain HTML/JS in `admin/`, served by the backend at `/admin` (user's choice: no separate frontend project).
- **Open access:** no protection for the screen or the admin API, by the user's choice; roles and permissions come later. Until then the backend must only be reachable from trusted networks. Anyone who can reach it can change or delete the catalogue.
- **Plain SQL with transactions:** services use `SqlDb` (`src/database/sql-db.ts`): TypeORM's pool in the app, PGlite in unit tests, so every admin rule runs its real SQL without a database server.
- **Optimistic locking:** PATCH/PUT bodies carry `updatedAt`, compared to the millisecond; a mismatch is 409 `CONCURRENT_UPDATE`.
- **New error code `BULK_INVALID`** (422) for bulk build creation, listing each failing item by `index` with a `reason`.
- **Derived data:** changing a value's attributes refreshes the filter sets of every product that uses it (not listed in §3, needed for ADR-014).
- **CSP:** the helmet CSP no longer sends `upgrade-insecure-requests`, because there is no TLS in front of the app yet. Otherwise `/admin` breaks when opened over plain http on a LAN address. Restore it when HTTPS arrives.

Why: catalogue data had to come from seeds until now. Consequence: Phase 6 must review the open admin surface; adding roles later means one guard on the `admin` controllers plus a login on the screen.

## ADR-019 · Saved designs (share links) stored by the backend (2026-12-15) · Accepted
The frontend's "share this design" link (`/watches/<slug>/d/<code>`) carries the build and its engraving, so the design has to be stored; until now the frontend mocked it. New table `designs` (schema amendment A2, migration `1797316800000-CreateDesigns`) and two storefront endpoints, S8 `POST /products/{slug}/designs` and S9 `GET /designs/{code}` (`api-design.md` §2).
- **Code:** 8 random characters from A–Z and 2–9 without O and I (32⁸ ≈ 10¹²), unique, retried on a clash. A code is the only key to a design; there is no listing.
- **Engraving:** checked with the S7 rules, stored as accepted (trimmed, default font filled in).
- **Immutable:** each save makes a new row; nothing updates a design.
- **Lifecycle:** deleting a build deletes its designs (`ON DELETE CASCADE`); an inactive build keeps them with `available: false`; a hidden product makes them 404.
- **Abuse:** it is the only public write, so it is limited to 30 saves per minute per client.
- **Shape:** our envelope and camelCase, like S1–S7. The frontend's own contract (`watches-fe/docs/API-CONTRACT.md`: `POST /designs`, snake_case, no envelope) differs, as do its catalogue paths; the frontend adapts in `src/lib/api`.

Why: the user asked for the mocked share link to use the real API. Consequence: personal text (engravings) is now stored with no expiry; Phase 6 should decide retention.
