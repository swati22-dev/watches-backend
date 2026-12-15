# Planning context for watches-backend

Reference material for planning and implementation. Read the file that matches the task; don't load everything.

| File | What it is |
|---|---|
| `admin.md` | **Admin API + screen** (ADR-018): pages, code map, rules, tests |
| `storefront.md` | **Phase 5**: storefront S1–S9 implementation notes (S8–S9 saved designs), behaviour decisions (ADR-017), tests, timings |
| `setup.md` | **Phase 4**: install, env, commands, folder layout, what the unit tests prove |
| `requirements.md` | **Phase 1 requirements** (approved 2026-12-11): scope, in/out, non-functional targets, open questions |
| `decisions.md` | Architecture decision log (ADR-001 …). Update when a decision changes |
| `api-design.md` | **Phase 3 API spec** (approved 2026-12-14; admin part deferred, ADR-015): conventions, 7 storefront + 27 admin endpoints, request/response shapes, error codes, design choices |
| `figma-screen-flow.md` | Summary of the Figma screen flow (PLP, PDP, configurator, engraving), data-relevant details and inconsistencies. Figma itself is not accessible |
| `db/schema.sql` | **Phase 2 approved DDL** (8 tables, 2 enums, integer identity PKs) + amendment A1 `product_facet_sets`. Source of `src/database/migrations/1797230400000-CreateCatalog.ts` |
| `db/validate-facets.mjs` | Copies Amatus to 1,000 products in SQL, compares PLP filters and filter counts through `variant_parts` vs `product_facet_sets` (amendment A1); same PGlite setup |
| `db/validate-schema.mjs` | Runs `schema.sql` on PGlite, seeds Amatus (90 builds) + 1,000 products, tries 8 invalid writes, times PLP/PDP reads. Needs `npm i @electric-sql/pglite@0.2.17` in a scratch folder: `node validate-schema.mjs path/to/schema.sql` |
| `artifacts/schema-review.html` | Phase 2 review page: UML diagram, jsonb shapes, trade-offs vs baseline, integrity/speed results, queries, DDL (open in a browser) |
| `artifacts/api-review.html` | Phase 3 review page: customer path with the call per step, endpoint tables, examples, errors, choices, tested queries |
| `artifacts/src/` | Generator for `schema-review.html`: `node gen.mjs ../../db/schema.sql ../schema-review.html` |

## Links

- Screen flow (Figma stand-in, Claude Doc): https://claude.ai/artifact/799AGtz3wzg3nxE2HCKLGF
- Baseline schema (Amatus product and variant schema): https://claude.ai/artifact/JtQws7TQxQW839RAHoYdCG
- Phase 2 schema review: https://claude.ai/artifact/CfZ7CSWPaNDRY3F37titZG
- Phase 3 API review: https://claude.ai/artifact/H62Ppn5sKQSdErkfTwswMT

## Phases

| Phase | What | Status |
|---|---|---|
| 1 | Requirements | Approved 2026-12-11 |
| 2 | Database schema + UML diagram | Approved 2026-12-14 (integer PKs) |
| 3 | API design | Approved 2026-12-14 (incl. amendment A1 `product_facet_sets`) |
| 4 | Project structure and setup (schema + storefront scope, ADR-015) | Approved 2026-12-14 (migration + seed applied to local DB) |
| 5 | Features with tests: storefront S1–S7 (`storefront.md`) | Awaiting approval |
| 6 | Review: security, edge cases, performance | — |
