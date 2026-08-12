import { createMockApi } from "@campus-ball/shared/mock";
import { describe, expect, it } from "vitest";

import { formatKickoff, publicCountCopy, publicRoleBlocker, publicRosters } from "./public-match";

describe("public match view model", () => {
  it("keeps confirmed and guests separate", async () => {
    const match = await createMockApi().getPublicMatch("friday-fill");
    expect(publicCountCopy(match)).toEqual({ headline: "6 confirmed", likely: "~5 likely", guests: "1 guest pending" });
    expect(publicRosters(match).verified).toHaveLength(6);
    expect(publicRosters(match).pendingGuests).toHaveLength(1);
  });

  it("omits unavailable turnout and zero guests", () => {
    expect(publicCountCopy({ minPlayers: 10, counts: { confirmed: 0, expectedTurnout: null, guestsPending: 0, checkedIn: 0 } })).toEqual({ headline: "0 confirmed", likely: null, guests: null });
  });

  it("describes a required role blocker", async () => {
    expect(publicRoleBlocker(await createMockApi().getPublicMatch("friday-fill"))).toBe("ball required before lock");
  });

  it("formats kickoff in the squad timezone", () => {
    expect(formatKickoff("2026-08-15T20:00:00.000Z").toUpperCase()).toContain("4:00 PM");
  });
});
