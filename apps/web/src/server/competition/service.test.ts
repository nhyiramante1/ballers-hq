import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("competition round transaction boundary", () => {
  it("locks the competition and defers reminder effects until the atomic round commits", async () => {
    const source = await readFile(new URL("./service.ts", import.meta.url), "utf8");
    const schedule = source.indexOf("async function schedule(");
    const transaction = source.indexOf("await db.transaction(async (tx)", schedule);
    const lock = source.indexOf('.for("update")', transaction);
    const insert = source.indexOf("insertCompetitionFixture(tx", lock);
    const transactionEnd = source.indexOf("    });\n    // The competition row lock", insert);
    const effects = source.indexOf("if (qstash)", transactionEnd);

    expect(schedule).toBeGreaterThanOrEqual(0);
    expect(transaction).toBeGreaterThan(schedule);
    expect(lock).toBeGreaterThan(transaction);
    expect(insert).toBeGreaterThan(lock);
    expect(transactionEnd).toBeGreaterThan(insert);
    expect(effects).toBeGreaterThan(transactionEnd);
  });
});
