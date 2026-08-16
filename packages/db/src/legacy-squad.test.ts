import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";

/**
 * Migration `0001` backfills every pre-squads match onto one canonical squad, and it has to
 * name that squad with SQL literals — SQL cannot call TypeScript. So the handle exists twice:
 * once as a rule in `@campus-ball/shared/squad`, once as a string in the migration.
 *
 * **This repo has been bitten five times by one value living in two places**, most recently
 * by a date that expired in the fixtures and in a test that had its own copy. CN-16 is open
 * on the general case. This is the cheapest guard available for this instance: the literal
 * cannot drift from the rule without a test failing.
 *
 * It reads the SQL rather than the database deliberately. There is no harness here that can
 * run a migration, so this asserts the one property that is checkable without one — and says
 * so rather than implying the backfill itself is covered.
 */
const source = readFileSync(
  fileURLToPath(new URL("../migrations/0001_nostalgic_abomination.sql", import.meta.url)),
  "utf8",
);

/**
 * Comments stripped, because these assertions are about what Postgres will *run*.
 *
 * Found by the tests failing on their own file: the migration's header quotes the generated
 * `ADD COLUMN ... NOT NULL` in order to explain why it was rewritten, and the negative
 * assertion below matched that explanation. A test that cannot tell a comment from a
 * statement is not checking the thing it claims to.
 */
const migration = source
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

describe("legacy squad backfill", () => {
  it("uses the handle the normalisation rule produces", () => {
    expect(migration).toContain(`'${LEGACY_SQUAD_HANDLE}'`);
    expect(migration).toContain(`'${LEGACY_SQUAD_NAME}'`);
  });

  /**
   * The three-step sequence is the entire content of the brief's "required after backfill".
   * A single `ADD COLUMN ... NOT NULL` fails on the first existing row, and this database has
   * real ones — so the order below is load-bearing, not stylistic.
   */
  it("adds the column nullable, backfills, then constrains — in that order", () => {
    const addColumn = migration.indexOf('ADD COLUMN IF NOT EXISTS "squad_id" uuid');
    const backfill = migration.indexOf('UPDATE "matches" m');
    const setNotNull = migration.indexOf('ALTER COLUMN "squad_id" SET NOT NULL');

    expect(addColumn).toBeGreaterThan(-1);
    expect(backfill).toBeGreaterThan(addColumn);
    expect(setNotNull).toBeGreaterThan(backfill);

    // The generated form. If it ever reappears the migration fails on the first real row.
    expect(migration).not.toContain('ADD COLUMN "squad_id" uuid NOT NULL');
  });

  it("guards every statement so a controlled retry converges", () => {
    for (const created of ["squads", "squad_members"]) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS "${created}"`);
    }
    // A retry must not move a match some later step or a human has already reassigned.
    expect(migration).toContain('AND m."squad_id" IS NULL');
    expect(migration).toContain('ON CONFLICT ("normalized_handle") DO NOTHING');
    expect(migration).toContain('ON CONFLICT ("squad_id", "user_id") DO NOTHING');
  });
});
