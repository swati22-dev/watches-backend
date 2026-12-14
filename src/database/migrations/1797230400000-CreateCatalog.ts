import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Catalogue schema approved in Phase 2 (integer identity keys, ADR-009) plus amendment A1 `product_facet_sets`
 * (ADR-014). Source of truth for review: .claude/context/db/schema.sql. One statement per query() call.
 */
export class CreateCatalog1797230400000 implements MigrationInterface {
  name = 'CreateCatalog1797230400000';

  static readonly UP: readonly string[] = [
    `CREATE TYPE product_status AS ENUM ('draft', 'active', 'archived')`,
    `CREATE TYPE variant_status AS ENUM ('active', 'inactive')`,
    `CREATE TABLE part_types (
        id          integer  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code        text        NOT NULL,
        name        text        NOT NULL,
        sort_order  smallint    NOT NULL DEFAULT 0,
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT part_types_code_uq UNIQUE (code),
        CONSTRAINT part_types_code_ck CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
      )`,
    `CREATE TABLE parts (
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
        CONSTRAINT parts_id_type_uq UNIQUE (id, part_type_id),
        CONSTRAINT parts_code_ck    CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
      )`,
    `CREATE INDEX parts_type_idx ON parts (part_type_id, sort_order)`,
    `CREATE TABLE part_values (
        id            integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        part_id       integer     NOT NULL,
        part_type_id  integer     NOT NULL,
        code          text        NOT NULL,
        label         text        NOT NULL,
        display_name  text        NOT NULL,
        description   text,
        attributes    jsonb       NOT NULL DEFAULT '{}'::jsonb,
        swatch_url    text,
        sort_order    smallint    NOT NULL DEFAULT 0,
        is_active     boolean     NOT NULL DEFAULT true,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT part_values_part_fk    FOREIGN KEY (part_id, part_type_id)
                                          REFERENCES parts (id, part_type_id) ON DELETE CASCADE,
        CONSTRAINT part_values_code_uq    UNIQUE (part_id, code),
        CONSTRAINT part_values_id_type_uq UNIQUE (id, part_type_id),
        CONSTRAINT part_values_code_ck    CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        CONSTRAINT part_values_attr_ck    CHECK (jsonb_typeof(attributes) = 'object')
      )`,
    `CREATE INDEX part_values_type_idx ON part_values (part_type_id)`,
    `CREATE INDEX part_values_attr_gin ON part_values USING gin (attributes jsonb_path_ops)`,
    `CREATE TABLE products (
        id                        integer        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code                      text           NOT NULL,
        slug                      text           NOT NULL,
        name                      text           NOT NULL,
        title                     text           NOT NULL,
        status                    product_status NOT NULL DEFAULT 'draft',
        base_price                numeric(10,2)  NOT NULL,
        currency                  char(3)        NOT NULL DEFAULT 'GBP',
        from_price                numeric(10,2),
        variant_count             integer        NOT NULL DEFAULT 0,
        plp_sort_rank             integer        NOT NULL DEFAULT 0,
        lead_time_weeks           smallint       NOT NULL DEFAULT 4,
        engraved_lead_time_weeks  smallint       NOT NULL DEFAULT 6,
        seo                       jsonb          NOT NULL DEFAULT '{}'::jsonb,
        details                   jsonb          NOT NULL DEFAULT '{}'::jsonb,
        media                     jsonb          NOT NULL DEFAULT '{}'::jsonb,
        plp                       jsonb          NOT NULL DEFAULT '{}'::jsonb,
        engraving                 jsonb,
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
      )`,
    `CREATE INDEX products_plp_rank_idx    ON products (plp_sort_rank, id)     WHERE status = 'active'`,
    `CREATE INDEX products_plp_price_idx   ON products (from_price, id)        WHERE status = 'active'`,
    `CREATE INDEX products_plp_newest_idx  ON products (published_at DESC, id) WHERE status = 'active'`,
    `CREATE TABLE product_steps (
        product_id    integer  NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        part_type_id  integer  NOT NULL REFERENCES part_types (id),
        label         text     NOT NULL,
        group_by      text,
        sort_order    smallint NOT NULL,
        PRIMARY KEY (product_id, part_type_id),
        CONSTRAINT product_steps_order_uq UNIQUE (product_id, sort_order) DEFERRABLE INITIALLY DEFERRED
      )`,
    `CREATE INDEX product_steps_type_idx ON product_steps (part_type_id)`,
    `CREATE TABLE variants (
        id               integer        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        product_id       integer        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        sku              text           NOT NULL,
        combination_key  text           NOT NULL,
        status           variant_status NOT NULL DEFAULT 'active',
        price            numeric(10,2),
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
        CONSTRAINT variants_id_product_uq   UNIQUE (id, product_id),
        CONSTRAINT variants_sku_ck          CHECK (sku ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
        CONSTRAINT variants_price_ck        CHECK (price IS NULL OR price >= 0),
        CONSTRAINT variants_featured_ck     CHECK (NOT is_featured OR plp_rank IS NOT NULL),
        CONSTRAINT variants_json_ck         CHECK (jsonb_typeof(media) = 'object'
                                                AND (source IS NULL OR jsonb_typeof(source) = 'object'))
      )`,
    `CREATE UNIQUE INDEX variants_one_default_uq ON variants (product_id) WHERE is_default`,
    `CREATE INDEX variants_featured_idx ON variants (plp_rank, id) WHERE is_featured AND status = 'active'`,
    `CREATE TABLE variant_parts (
        variant_id     integer  NOT NULL,
        product_id     integer  NOT NULL,
        part_type_id   integer  NOT NULL,
        part_value_id  integer  NOT NULL,
        PRIMARY KEY (variant_id, part_type_id),
        CONSTRAINT variant_parts_variant_fk FOREIGN KEY (variant_id, product_id)
                                            REFERENCES variants (id, product_id) ON DELETE CASCADE,
        CONSTRAINT variant_parts_step_fk    FOREIGN KEY (product_id, part_type_id)
                                            REFERENCES product_steps (product_id, part_type_id)
                                            DEFERRABLE INITIALLY DEFERRED,
        CONSTRAINT variant_parts_value_fk   FOREIGN KEY (part_value_id, part_type_id)
                                            REFERENCES part_values (id, part_type_id)
      )`,
    `CREATE INDEX variant_parts_product_idx ON variant_parts (product_id, part_type_id, part_value_id)`,
    `CREATE INDEX variant_parts_value_idx   ON variant_parts (part_value_id)`,
    `CREATE TABLE product_facet_sets (
        product_id   integer NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        facets       jsonb   NOT NULL,
        build_count  integer NOT NULL,
        PRIMARY KEY (product_id, facets),
        CONSTRAINT product_facet_sets_count_ck CHECK (build_count > 0),
        CONSTRAINT product_facet_sets_json_ck  CHECK (jsonb_typeof(facets) = 'object')
      )`,
    `CREATE INDEX product_facet_sets_gin ON product_facet_sets USING gin (facets jsonb_path_ops)`,
  ];

  static readonly DOWN: readonly string[] = [
    'DROP TABLE IF EXISTS product_facet_sets',
    'DROP TABLE IF EXISTS variant_parts',
    'DROP TABLE IF EXISTS variants',
    'DROP TABLE IF EXISTS product_steps',
    'DROP TABLE IF EXISTS products',
    'DROP TABLE IF EXISTS part_values',
    'DROP TABLE IF EXISTS parts',
    'DROP TABLE IF EXISTS part_types',
    'DROP TYPE IF EXISTS variant_status',
    'DROP TYPE IF EXISTS product_status',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of CreateCatalog1797230400000.UP)
      await queryRunner.query(statement);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const statement of CreateCatalog1797230400000.DOWN)
      await queryRunner.query(statement);
  }
}
