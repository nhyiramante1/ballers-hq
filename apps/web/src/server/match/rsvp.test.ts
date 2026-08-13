import { describe, expect, it } from "vitest";
import { isEligibleForWaitlistPromotion, shouldReleaseRoles } from "./rsvp";

describe("RSVP consistency guards", () => {
  it("releases held roles when a player stops occupying a confirmed place", () => {
    expect(shouldReleaseRoles("out")).toBe(true);
    expect(shouldReleaseRoles("waitlist")).toBe(true);
    expect(shouldReleaseRoles("in")).toBe(false);
    expect(shouldReleaseRoles("conditional")).toBe(false);
  });

  it("never lets an unverified waiter consume confirmed capacity", () => {
    expect(isEligibleForWaitlistPromotion({ rsvp: "waitlist", isVerified: false })).toBe(false);
    expect(isEligibleForWaitlistPromotion({ rsvp: "waitlist", isVerified: true })).toBe(true);
  });
});
