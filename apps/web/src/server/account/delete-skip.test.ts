import { describe, expect, it } from "vitest";

import { ApiError } from "../errors";
import { isSkippableMatchLoadFailure } from "./delete";

/**
 * **CV-175.** Account deletion skips a hosted or joined match it cannot load, so one odd match
 * cannot block a deletion Apple requires to work. **This pins that the skip stays narrow.**
 *
 * The inline version of this check was unprotected: widening the catch to swallow every error left
 * the whole suite green. A real fault must still fail the transaction — a deletion that half
 * happened and reported success is worse than one that failed loudly.
 */
describe("which match-load failures account deletion may skip", () => {
  it("skips the not-found the squad check and the missing row both raise", () => {
    expect(isSkippableMatchLoadFailure(new ApiError("not_found", "Match not found"))).toBe(true);
  });

  it("does not skip another ApiError, however similar it looks", () => {
    expect(isSkippableMatchLoadFailure(new ApiError("forbidden", "Match not found"))).toBe(false);
    expect(isSkippableMatchLoadFailure(new ApiError("squad_not_found", "Squad not found"))).toBe(false);
  });

  it("does not skip a driver or programming failure", () => {
    expect(isSkippableMatchLoadFailure(new Error("deadlock detected"))).toBe(false);
    expect(isSkippableMatchLoadFailure(new TypeError("undefined is not a function"))).toBe(false);
    expect(isSkippableMatchLoadFailure("Match not found")).toBe(false);
    expect(isSkippableMatchLoadFailure(null)).toBe(false);
  });
});
