# Setup and commands (Phase 4)

## Requirements
Node 24, npm 11, PostgreSQL 16 (local install, or `docker compose up -d` with the included `docker-compose.yml`).

## First run
```bash
npm install
cp .env.example .env          # set DB_USER / DB_PASSWORD
npm run migration:run         # creates the database if missing, builds, applies migrations
npm run seed:amatus           # sample catalogue: Amatus, 23 options, 90 builds (safe to re-run)
npm run start:dev             # http://localhost:3000/api  ·  docs: /api/docs  ·  health: /api/health/live, /api/health/ready
```

## Commands
| Command | What it does |
|---|---|
| `npm run typecheck` / `lint` / `build` | tsc, oxlint (type-aware), nest build to `dist/` |
| `npm test` | Unit tests (Vitest). Includes the migration + seed on PGlite, so no database is needed |
| `npm run test:e2e` | e2e tests in `test/` against the database from `.env` |
| `npm run migration:run` / `migration:revert` / `migration:show` | TypeORM CLI against `dist/database/data-source.js` |
| `npm run migration:create --name=Thing` | Empty migration file |
| `npm run seed:amatus` | Loads the Amatus sample (needs migrations applied) |

## Layout
```
src/
  main.ts, app.module.ts, app.setup.ts, swagger.ts
  common/    errors (AppException, codes, constraint messages), filters, http (envelope, pagination), logging
  config/    configuration.ts (typed config), env.validation.ts (fails start-up on bad env)
  database/  data-source.ts (CLI), database.module.ts, migrations/, seeds/ (amatus.data.ts, amatus.seed.ts)
  modules/
    catalog/  persistence/ (8 entities, derived.ts), catalog.types.ts (jsonb shapes), catalog.constants.ts (facet filters)
    health/   /api/health/live, /api/health/ready
scripts/     create-db.mjs, seed-amatus.mjs
test/        e2e specs
```

## What the unit tests prove (no database server)
- The CreateCatalog migration runs up and down cleanly on PGlite.
- Entities map exactly the columns and primary keys the migration creates.
- The Amatus seed gives 90 builds (default `AMT-MS-CS-BKS-BAR`), 360 build parts, from price 1800.00, 15 facet sets; re-running adds nothing.
- `refreshDerived` follows status and price changes; a dial value cannot fill the bezel slot.
- Storefront: query parsing, configurator, engraving, money, and every storefront SQL query (S1–S7) on PGlite. HTTP behaviour is covered by `test/storefront.e2e-spec.ts` against the real database.
