# watches-backend — Phase 1 requirements summary

Status: **draft, awaiting approval** · 2026-12-11

Sources:
- Screen flow (Figma stand-in): https://claude.ai/artifact/799AGtz3wzg3nxE2HCKLGF — summary in [figma-screen-flow.md](figma-screen-flow.md)
- Baseline schema: https://claude.ai/artifact/JtQws7TQxQW839RAHoYdCG ("Amatus product and variant schema")
- Configuration_Matrix.xlsx (not yet in repo)

## 1. Purpose
A catalogue backend for an e-commerce watch site. It powers the **product listing page (PLP)** and the
**product detail page with configurator (PDP)**. Customers pick a dial, case, bezel and strap, plus an
optional engraving. The configurator only offers builds that exist in the configuration matrix.

## 2. Users
- Anonymous storefront visitors: read-only APIs.
- Catalogue editors: write APIs. **No authentication in the MVP**; every endpoint is open. Write endpoints are
  grouped so a guard can be added later without changing routes.

## 3. In scope (MVP)
| # | Capability | Notes |
|---|---|---|
| R1 | Manage **parts**: part families (e.g. Apex Dial, Fluted Bezel) and their values | 7 families, 23 values today |
| R2 | Manage **products** (e.g. Amatus): name, base price, status, SEO, details/specs, media, configurator steps, engraving rules, lead times, PLP settings | |
| R3 | Manage **variants**: each valid build = one value per part type, with SKU, optional price override, renders (front/side/back), default flag, featured-on-PLP flag | 90 per product today; target ~80–90 |
| R4 | **PLP API**: active products with "From" price, card image, card specs, default build; featured variants as extra cards; pagination, sorting | |
| R5 | **PDP API**: product by slug, with its steps, the part values it uses, engraving and lead times | |
| R6 | **Choices left**: given a partial selection, return the values still valid for each step | Steel/gold never mix |
| R7 | **Resolve a build**: given a full selection, return exactly one variant (SKU, price, renders) or a clear error | |
| R8 | **Engraving validation**: location, font allowed for that location, max characters | dial 10, back 16, side/plaque 20 |
| R9 | Lead time: 4 weeks standard, 6 with engraving | per product |
| R10 | Seed data for Amatus (7 part families, 90 variants) | from the schema artifact |

## 4. Out of scope
Cart, checkout, payment, users/auth, appointments, pre-order, stores, wishlist, finance, search panel UI
copy, FAQs and information drawers, stock levels, multi-currency (GBP only; column kept), multi-language,
file upload (images are URLs; renders follow `/renders/{product}/{sku}/{view}.webp`), deployment and CI.

## 5. Non-functional
- **Scale:** 1,000 products × ~90 variants ≈ 90k variant rows, ~360k part references. PLP p95 < 150 ms, PDP
  (product + options) p95 < 100 ms on a single Postgres instance, without a cache.
- **Integrity:** a variant can only reference part values that exist; one variant per combination per product;
  unique SKU; unique slug.
- **Stack:** NestJS + TypeScript, PostgreSQL 16, **TypeORM** with migrations (no `synchronize`).
- **Quality:** each feature ships with unit and integration tests (Jest + real Postgres via Testcontainers),
  a migration and a short doc. ESLint + Prettier, OpenAPI/Swagger, Docker Compose for local Postgres.

## 6. Points to settle in Phase 2 (schema review)
The baseline schema fits the MVP. These points need a decision before migrations are written:

1. **Parts are global, not linked to a product.** The PDP query loads *every* active part. With 1,000 products,
   it must load only the parts that product's variants use. Options: derive them from the product's variants, or add a
   `product_parts` link.
2. **Variant → part value links live in jsonb and are checked by a trigger.** That works, but there is no
   real foreign key, and renaming a value code silently breaks combination keys and SKUs. Alternative: a
   `part_values` table plus a `variant_parts (variant_id, part_value_id)` join, which gives real FKs and simple
   PLP filters (e.g. "blue dial"). Trade-off: more joins vs stronger integrity.
3. **Logic in SQL functions** (`pdp_available_options`, `pdp_resolve_variant`, triggers) vs **in the NestJS
   service**. With ~90 variants per product, the service can load them once and compute choices in memory.
   That logic is easier to unit-test and stays inside TypeORM. Recommendation: keep constraints in the DB and
   choice logic in the service.
4. **Slug inside `seo` jsonb.** It is the main lookup key, so I recommend promoting it to a real column with a
   unique index.
5. **Status columns are free text.** I recommend Postgres enums or check constraints.

## 7. Open questions (not answered by the artifacts)
1. **Price:** £1,800 (microsite) or £1,750 (main site)? Any price per option (e.g. gold +£X) or engraving
   surcharge, or only the per-variant override?
2. **PLP filters and sort:** which ones? Proposed: dial colour, case metal, strap material, price range; sort by
   rank, price, newest.
3. **Listing cards** AB376, AB465, AB792, AB638: are these featured variants of Amatus, or separate products?
4. **Companion files** `amatus_product_schema.sql` and `.json`: please add them to the repo so they can become
   the first migration and the seed.
5. **Importing the matrix:** is the seed enough, or do you want an import from Configuration_Matrix.xlsx (CLI or
   endpoint) for new products?
6. **"You'll also love"** and search: include them in the MVP or defer? Proposed: defer.
