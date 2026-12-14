# watches-backend

Catalogue backend for a watch configurator shop: products, parts and pre-built variants (builds) that drive the PLP and PDP.
NestJS 12 + TypeScript (ESM) + PostgreSQL 16 + TypeORM. Toolchain mirrors `../pim-be` (ADR-016).

## Scope now
Schema + **storefront API** (S1–S7 in `.claude/context/api-design.md`). The admin API is designed but deferred (ADR-015): do not build admin endpoints until asked.
Endpoints are open (no auth, ADR-003). No deployment target yet.

## Where things are
- All docs, decisions, artifacts, plans and memory live under `.claude/` (no README or docs folder at the root). Start at `.claude/context/README.md`.
- Decisions: `.claude/context/decisions.md` (ADR log, newest at the bottom). Add an ADR when a decision changes modules, data or contracts.
- Approved DDL: `.claude/context/db/schema.sql`. The migration `src/database/migrations/1797230400000-CreateCatalog.ts` is built from it; keep them in step.
- Code: `src/common` (errors, envelope, pagination, logging), `src/config`, `src/database` (data source, migrations, seeds), `src/modules/catalog` (entities, derived data, `storefront/` = S1–S7), `src/modules/health`.
- Setup and commands: `.claude/context/setup.md`.

## Working rules
- Work in phases; each needs the user's approval before the next (`.claude/context/README.md` has the status).
- Every feature ships with tests (`*.spec.ts` unit, `test/*.e2e-spec.ts` e2e), the migration if the schema changes, and a short note in `.claude/context/`.
- Responses use the envelope `{ success, data, meta?, correlationId, timestamp }`; errors throw `AppException` subclasses with codes from `src/common/errors/error-codes.ts`.
- Write paths that change builds or a product's base price must call `refreshDerived(run, productId)` in the same transaction (ADR-008, ADR-014).
- Before finishing: `npm run typecheck && npm run lint && npm test && npm run build`.
