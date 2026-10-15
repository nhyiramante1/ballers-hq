import { describe, expect, it } from "vitest";
import { parseLateRepairArgs } from "../../../scripts/repair-late-threshold";

describe("historical repair command safety", () => {
  it("defaults to dry-run without a database operation", () => expect(parseLateRepairArgs([])).toEqual({ apply: false, expectedFingerprint: undefined }));
  it.each([["--apply"], ["--expect", "a".repeat(64)], ["--apply", "--expect", "bad"], ["--force"], ["--aply"]])(
    "rejects incomplete or unknown flags: %j", (...args) => expect(() => parseLateRepairArgs(args)).toThrow(),
  );
  it("requires both explicit apply and the reviewed candidate fingerprint", () => {
    expect(parseLateRepairArgs(["--apply", "--expect", "a".repeat(64)]))
      .toEqual({ apply: true, expectedFingerprint: "a".repeat(64) });
  });
});
