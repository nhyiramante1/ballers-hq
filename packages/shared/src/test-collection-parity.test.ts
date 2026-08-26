import { describe, expect, it } from "vitest";
import {
  assertCollectionParity,
  collectionDifference,
  parseInventoryPaths,
  parseVitestPaths,
} from "../../../scripts/test-collection-parity.mjs";

describe("test collection parity", () => {
  it("normalizes Vitest project prefixes and Windows separators", () => {
    expect(parseVitestPaths("[web-fast] apps\\web\\src\\home.test.ts\n")).toEqual([
      "apps/web/src/home.test.ts",
    ]);
    expect(parseInventoryPaths("./apps/web/src/home.test.ts\r\n")).toEqual([
      "apps/web/src/home.test.ts",
    ]);
  });

  it("accepts the same paths in any order", () => {
    expect(() => assertCollectionParity(["b.test.ts", "a.test.ts"], ["a.test.ts", "b.test.ts"]))
      .not.toThrow();
  });

  it("reports missing and unexpected paths symmetrically", () => {
    expect(collectionDifference(["kept.test.ts", "missing.test.ts"], ["kept.test.ts", "new.test.ts"]))
      .toEqual({
        duplicateExpected: [],
        duplicateActual: [],
        missing: ["missing.test.ts"],
        unexpected: ["new.test.ts"],
      });
  });

  it("rejects a duplicate collected path", () => {
    expect(() => assertCollectionParity(["one.test.ts"], ["one.test.ts", "one.test.ts"]))
      .toThrow(/duplicate Vitest paths[\s\S]*one\.test\.ts/);
  });

  it("rejects output that is not a Vitest project path", () => {
    expect(() => parseVitestPaths("unexpected diagnostic")).toThrow(/Unexpected Vitest list output/);
  });
});
