import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("recommended venue region migration", () => {
  it("adds a nullable timezone and marks only existing curated venues as Detroit", async () => {
    const migration = await readFile(
      new URL("../migrations/0034_recommended_venue_region.sql", import.meta.url),
      "utf8",
    );

    expect(migration).toContain('ALTER TABLE "venues" ADD COLUMN "timezone" text');
    expect(migration).toContain(
      `UPDATE "venues" SET "timezone" = 'America/Detroit' WHERE "squad_id" IS NULL`,
    );
    expect(migration).not.toMatch(/UPDATE "venues" SET "timezone" = 'America\/Detroit'(?![^;]*"squad_id" IS NULL)/);
  });
});
