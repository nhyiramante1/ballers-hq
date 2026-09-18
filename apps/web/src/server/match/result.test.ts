import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("CV-187 result write ordering guard", () => {
  it("samples the production clock only after loadMatchForUpdate acquires the row lock", async () => {
    const source = await readFile(new URL("./result.ts", import.meta.url), "utf8");
    const transaction = source.indexOf("db.transaction(async (tx)");
    const lock = source.indexOf("await loadMatchForUpdate(tx, args.matchId)", transaction);
    const clock = source.indexOf("const now = args.now ?? new Date()", transaction);
    expect(transaction).toBeGreaterThanOrEqual(0);
    expect(lock).toBeGreaterThan(transaction);
    expect(clock).toBeGreaterThan(lock);
  });
});
