/**
 * Readable messages for database constraints, keyed by constraint name (`ck_catalog_icon_one_owner` → "An icon can belong
 * to only one owner …"). Technical only: each context lists its own in its `contracts` file and the composition root
 * (AppModule) provides the merged map. The error filter looks a violated constraint up here and falls back to its
 * generic message when the name is not listed. The error code (DUPLICATE_VALUE, CONSTRAINT_VIOLATION …) never changes.
 */
export const CONSTRAINT_MESSAGES = Symbol('CONSTRAINT_MESSAGES');

export type ConstraintMessages = Readonly<Record<string, string>>;
