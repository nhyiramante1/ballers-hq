import { describe, expect, it } from "vitest";
import { normalizeSnapHandle } from "./guest";

describe("normalizeSnapHandle", () => {
  it("stores a canonical handle without whitespace, @ prefixes, or case differences", () => {
    expect(normalizeSnapHandle("  @@CampusKeeper  ")).toBe("campuskeeper");
  });

  it("does not strip @ characters from the middle of a handle", () => {
    expect(normalizeSnapHandle("campus@keeper")).toBe("campus@keeper");
  });
});
