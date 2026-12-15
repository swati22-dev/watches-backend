-- watches-backend · Phase 2 approved schema (reference DDL, not a migration)
-- PostgreSQL 16. Approved 2026-12-14 with integer identity PKs (ADR-009). Becomes the first TypeORM migration.
-- Baseline: "Amatus product and variant schema" artifact (products / variants / parts).

-- ───────────────────────── enums ─────────────────────────
CREATE TYPE product_status AS ENUM ('draft', 'active', 'archived');
CREATE TYPE variant_status AS ENUM ('active', 'inactive');

-- ───────────────────────── part_types ─────────────────────────
-- Lookup of configurator dimensions: case, bezel, dial, strap. Small, rarely changes.
CREATE TABLE part_types (
  id          integer  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text        NOT NULL,
  name        text        NOT NULL,
  sort_order  smallint    NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT part_types_code_uq UNIQUE (code),
  CONSTRAINT part_types_code_ck CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

-- ───────────────────────── parts ─────────────────────────
-- A part family from the matrix (Apex Dial, Fluted Bezel, Leather Strap…). Shared by all products.
CREATE TABLE parts (
  id           integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  part_type_id integer     NOT NULL REFERENCES part_types (id),
  code         text        NOT NULL,
  name         text        NOT NULL,
  description  text,
  sort_order   smallint    NOT NULL DEFAULT 0,
  is_active    boolean     NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parts_code_uq    UNIQUE (code),
  CONSTRAINT parts_id_type_uq UNIQUE (id, part_type_id),          -- target of part_values' composite FK
  CONSTRAINT parts_code_ck    CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE INDEX parts_type_idx ON parts (part_type_id, sort_order);

-- ───────────────────────── part_values ─────────────────────────
-- One selectable option of a family (Blue dial, steel indexes). Was parts.values jsonb[] in the baseline.
-- part_type_id is copied from the family and pinned by the composite FK, so variant_parts can check it.
CREATE TABLE part_values (
  id            integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  part_id       integer     NOT NULL,
  part_type_id  integer     NOT NULL,
  code          text        NOT NULL,
  label         text        NOT NULL,
  display_name  text        NOT NULL,
  description   text,
  attributes    jsonb       NOT NULL DEFAULT '{}'::jsonb,            -- {"colour":"blue","indexes":"steel"}
  swatch_url    text,
  sort_order    smallint    NOT NULL DEFAULT 0,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT part_values_part_fk    FOREIGN KEY (part_id, part_type_id)
                                    REFERENCES parts (id, part_type_id) ON DELETE CASCADE,
  CONSTRAINT part_values_code_uq    UNIQUE (part_id, code),
  CONSTRAINT part_values_id_type_uq UNIQUE (id, part_type_id),      -- target of variant_parts' composite FK
  CONSTRAINT part_values_code_ck    CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT part_values_attr_ck    CHECK (jsonb_typeof(attributes) = 'object')
);
CREATE INDEX part_values_type_idx ON part_values (part_type_id);
CREATE INDEX part_values_attr_gin ON part_values USING gin (attributes jsonb_path_ops);

-- ───────────────────────── products ─────────────────────────
CREATE TABLE products (
  id                        integer        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code                      text           NOT NULL,
  slug                      text           NOT NULL,              -- promoted out of seo jsonb
  name                      text           NOT NULL,
  title                     text           NOT NULL,
  status                    product_status NOT NULL DEFAULT 'draft',
  base_price                numeric(10,2)  NOT NULL,
  currency                  char(3)        NOT NULL DEFAULT 'GBP',
  from_price                numeric(10,2),                        -- derived: min active variant price
  variant_count             integer        NOT NULL DEFAULT 0,    -- derived: active variants
  plp_sort_rank             integer        NOT NULL DEFAULT 0,
  lead_time_weeks           smallint       NOT NULL DEFAULT 4,
  engraved_lead_time_weeks  smallint       NOT NULL DEFAULT 6,
  seo                       jsonb          NOT NULL DEFAULT '{}'::jsonb,
  details                   jsonb          NOT NULL DEFAULT '{}'::jsonb,
  media                     jsonb          NOT NULL DEFAULT '{}'::jsonb,
  plp                       jsonb          NOT NULL DEFAULT '{}'::jsonb,
  engraving                 jsonb,                                -- null = engraving not offered
  published_at              timestamptz,
  created_at                timestamptz    NOT NULL DEFAULT now(),
  updated_at                timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT products_code_uq      UNIQUE (code),
  CONSTRAINT products_slug_uq      UNIQUE (slug),
  CONSTRAINT products_code_ck      CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT products_slug_ck      CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT products_price_ck     CHECK (base_price >= 0 AND (from_price IS NULL OR from_price >= 0)),
  CONSTRAINT products_currency_ck  CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT products_lead_ck      CHECK (lead_time_weeks > 0 AND engraved_lead_time_weeks >= lead_time_weeks),
  CONSTRAINT products_json_ck      CHECK (jsonb_typeof(seo) = 'object' AND jsonb_typeof(details) = 'object'
                                      AND jsonb_typeof(media) = 'object' AND jsonb_typeof(plp) = 'object'
                                      AND (engraving IS NULL OR jsonb_typeof(engraving) = 'object'))
);
CREATE INDEX products_plp_rank_idx    ON products (plp_sort_rank, id)     WHERE status = 'active';
CREATE INDEX products_plp_price_idx   ON products (from_price, id)        WHERE status = 'active';
CREATE INDEX products_plp_newest_idx  ON products (published_at DESC, id) WHERE status = 'active';

-- ───────────────────────── product_steps ─────────────────────────
-- Which part types a product's configurator offers, in which order. Was products.configurator.steps jsonb.
CREATE TABLE product_steps (
  product_id    integer  NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  part_type_id  integer  NOT NULL REFERENCES part_types (id),
  label         text     NOT NULL,
  group_by      text,                                              -- attribute key, e.g. 'colour'
  sort_order    smallint NOT NULL,
  PRIMARY KEY (product_id, part_type_id),
  CONSTRAINT product_steps_order_uq UNIQUE (product_id, sort_order) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX product_steps_type_idx ON product_steps (part_type_id);

-- ───────────────────────── variants ─────────────────────────
-- One valid build from the configuration matrix.
CREATE TABLE variants (
  id               integer        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id       integer        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku              text           NOT NULL,
  combination_key  text           NOT NULL,   -- part_type_id:part_value_id pairs, sorted; built by the service
  status           variant_status NOT NULL DEFAULT 'active',
  price            numeric(10,2),             -- null = product base_price
  is_default       boolean        NOT NULL DEFAULT false,
  is_featured      boolean        NOT NULL DEFAULT false,
  plp_rank         integer,
  card_title       text,
  media            jsonb          NOT NULL DEFAULT '{}'::jsonb,
  source           jsonb,
  created_at       timestamptz    NOT NULL DEFAULT now(),
  updated_at       timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT variants_sku_uq          UNIQUE (sku),
  CONSTRAINT variants_combination_uq  UNIQUE (product_id, combination_key),
  CONSTRAINT variants_id_product_uq   UNIQUE (id, product_id),        -- target of variant_parts' composite FK
  CONSTRAINT variants_sku_ck          CHECK (sku ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  CONSTRAINT variants_price_ck        CHECK (price IS NULL OR price >= 0),
  CONSTRAINT variants_featured_ck     CHECK (NOT is_featured OR plp_rank IS NOT NULL),
  CONSTRAINT variants_json_ck         CHECK (jsonb_typeof(media) = 'object'
                                          AND (source IS NULL OR jsonb_typeof(source) = 'object'))
);
CREATE UNIQUE INDEX variants_one_default_uq ON variants (product_id) WHERE is_default;
CREATE INDEX variants_featured_idx ON variants (plp_rank, id) WHERE is_featured AND status = 'active';

-- ───────────────────────── variant_parts ─────────────────────────
-- Exactly one part value per configurator step. Was variants.parts jsonb + trigger in the baseline.
-- Three composite FKs make the database reject: a value of the wrong type, a type the product
-- doesn't offer, and a product_id that disagrees with the variant's.
CREATE TABLE variant_parts (
  variant_id     integer  NOT NULL,
  product_id     integer  NOT NULL,
  part_type_id   integer  NOT NULL,
  part_value_id  integer  NOT NULL,
  PRIMARY KEY (variant_id, part_type_id),
  CONSTRAINT variant_parts_variant_fk FOREIGN KEY (variant_id, product_id)
                                      REFERENCES variants (id, product_id) ON DELETE CASCADE,
  CONSTRAINT variant_parts_step_fk    FOREIGN KEY (product_id, part_type_id)
                                      REFERENCES product_steps (product_id, part_type_id)
                                      DEFERRABLE INITIALLY DEFERRED,       -- checked at commit, so a product delete can cascade
  CONSTRAINT variant_parts_value_fk   FOREIGN KEY (part_value_id, part_type_id)
                                      REFERENCES part_values (id, part_type_id)
);
CREATE INDEX variant_parts_product_idx ON variant_parts (product_id, part_type_id, part_value_id);
CREATE INDEX variant_parts_value_idx   ON variant_parts (part_value_id);

-- ───────────────────────── AMENDMENT A1 (proposed in Phase 3, ADR-014) ─────────────────────────
-- product_facet_sets: derived. One row per distinct combination of filterable attribute values among a
-- product's ACTIVE builds, e.g. {"dial.colour":"blue","case.metal":"steel","strap.material":"leather"}.
-- ~13 rows per product (vs 360 variant_parts rows). Rebuilt for one product by the service in the same
-- transaction as from_price (ADR-008). Serves PLP combined filters and filter counts.
-- Measured on PGlite at 1,000 products: filters 236 → 38 ms, counts 1,160 → 52–107 ms, identical results.
CREATE TABLE product_facet_sets (
  product_id   integer NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  facets       jsonb   NOT NULL,                 -- keys "<part_type>.<attribute>" from the filter allow-list
  build_count  integer NOT NULL,
  PRIMARY KEY (product_id, facets),
  CONSTRAINT product_facet_sets_count_ck CHECK (build_count > 0),
  CONSTRAINT product_facet_sets_json_ck  CHECK (jsonb_typeof(facets) = 'object')
);
CREATE INDEX product_facet_sets_gin ON product_facet_sets USING gin (facets jsonb_path_ops);

-- ───────────────────────── AMENDMENT A2 (Phase 5, ADR-019) ─────────────────────────
-- designs: saved designs, the storefront's share links (/watches/<slug>/d/<code>): one build plus its
-- engravings, found by a short public code (8 characters, no 0/O/1/I). Immutable once written.
-- engravings holds what the S7 rules accepted: [{ location, font, text }] (trimmed, font filled in).
-- Deleting a build deletes its designs; the link would be dead anyway.
CREATE TABLE designs (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text        NOT NULL,
  variant_id  integer     NOT NULL,
  engravings  jsonb       NOT NULL DEFAULT '[]',
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT designs_variant_fk    FOREIGN KEY (variant_id) REFERENCES variants (id) ON DELETE CASCADE,
  CONSTRAINT designs_code_uq       UNIQUE (code),
  CONSTRAINT designs_code_ck       CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  CONSTRAINT designs_engravings_ck CHECK (jsonb_typeof(engravings) = 'array')
);
CREATE INDEX designs_variant_idx ON designs (variant_id);
