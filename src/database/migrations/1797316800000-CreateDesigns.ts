import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saved designs: the storefront's share links (ADR-019). One row per shared build + engraving, found by a short public
 * code. Immutable once written. Deleting a build deletes its designs (the link is dead either way). Source of truth
 * for review: .claude/context/db/schema.sql.
 */
export class CreateDesigns1797316800000 implements MigrationInterface {
  name = 'CreateDesigns1797316800000';

  static readonly UP: readonly string[] = [
    `CREATE TABLE designs (
        id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code        text        NOT NULL,
        variant_id  integer     NOT NULL,
        engravings  jsonb       NOT NULL DEFAULT '[]',
        created_at  timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT designs_variant_fk     FOREIGN KEY (variant_id) REFERENCES variants (id) ON DELETE CASCADE,
        CONSTRAINT designs_code_uq        UNIQUE (code),
        CONSTRAINT designs_code_ck        CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
        CONSTRAINT designs_engravings_ck  CHECK (jsonb_typeof(engravings) = 'array')
      )`,
    `CREATE INDEX designs_variant_idx ON designs (variant_id)`,
  ];

  static readonly DOWN: readonly string[] = ['DROP TABLE IF EXISTS designs'];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of CreateDesigns1797316800000.UP)
      await queryRunner.query(statement);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const statement of CreateDesigns1797316800000.DOWN)
      await queryRunner.query(statement);
  }
}
