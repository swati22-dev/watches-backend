---
paths:
  - "src/**/*.entity.ts"
  - "src/database/**"
  - "src/modules/catalog/persistence/**"
---

# Database rules

- `synchronize` stays false. Every schema change is a hand-written migration in `src/database/migrations/`, mirrored in `.claude/context/db/schema.sql`, and reviewed before committing.
- Primary keys: `integer GENERATED ALWAYS AS IDENTITY` (ADR-009); link tables use composite keys. Business codes (`code`, `slug`, `sku`) are UNIQUE text columns with a format CHECK, never keys.
- Name every constraint (`<table>_<what>_uq|_ck|_fk`) and add a readable message for it in `CATALOG_CONSTRAINT_MESSAGES` when a user can trigger it.
- Build integrity comes from composite FKs on `variant_parts` (ADR-006). Do not replace them with triggers or service checks.
- Entities map the tables; they do not define them: relations use `createForeignKeyConstraints: false` and `Relation<T>` property types (ESM import cycles). `entities.spec.ts` fails if an entity and the migration drift apart.
- Money is `numeric(10,2)`, read as a string; never convert it to a JS number for arithmetic.
- jsonb only for content read whole (seo, details, media, plp, engraving, value attributes); never for references to other rows.
- Derived data (`products.from_price`, `variant_count`, `product_facet_sets`) is only written by `refreshDerived` / `refreshAllDerived`.
- Index every FK column used for lookups and every column a list endpoint filters or sorts by.
