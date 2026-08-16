import { MATCH_STATUS } from "@campus-ball/shared";
import { createMockApi } from "@campus-ball/shared/mock";
import { describe, expect, it } from "vitest";

import { assertGuestTapInAllowed } from "@/server/match/guest";
import { acceptsGuestTapIn, formatKickoff, publicCountCopy, publicHeadline, publicRoleBlocker, publicRosters, showsReliabilityMark, thresholdSlots } from "./public-match";

describe("public match view model", () => {
  /**
   * The poster and the server, asked the same question about the same status.
   *
   * **Written as an agreement rather than a second list**, for the reason CV-34 paid for:
   * a list can only ever restate what the implementation already believes, so it passes
   * whichever way the rule drifts. `acceptsGuestTapIn` claims in its docblock to mirror
   * `assertGuestTapInAllowed`, and until now the only thing checking that claim was two
   * hardcoded arrays holding the same four names as the function under test.
   *
   * Iterated over `MATCH_STATUS` rather than a literal, so a status added to the domain
   * vocabulary arrives here without anyone remembering to add it — which is the case a
   * list cannot cover and the one most likely to be missed.
   *
   * The two are in agreement today; this binds them so they stay that way.
   */
  it.each(MATCH_STATUS)("agrees with the server about a guest tapping in on a %s match", (status) => {
    let serverAllows = true;
    try {
      assertGuestTapInAllowed(status);
    } catch {
      serverAllows = false;
    }

    expect(acceptsGuestTapIn(status)).toBe(serverAllows);
  });

  it("offers guest tap-in on exactly the statuses accepted by the server", () => {
    for (const status of ["filling", "at_risk", "locked", "live"] as const) {
      expect(acceptsGuestTapIn(status)).toBe(true);
    }
    for (const status of ["draft", "cancelled", "completed", "settled"] as const) {
      expect(acceptsGuestTapIn(status)).toBe(false);
    }
  });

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

describe("publicHeadline", () => {
  it("answers the question rather than labelling the state", () => {
    const base = { counts: { confirmed: 8, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10 };
    expect(publicHeadline({ ...base, status: "locked" })).toEqual({ headline: "Match is on", tone: "primary" });
    expect(publicHeadline({ ...base, status: "filling" })).toEqual({ headline: "2 more to lock", tone: "muted" });
    expect(publicHeadline({ ...base, status: "at_risk" })).toEqual({ headline: "At risk — need 2 more", tone: "warning" });
  });

  it("says '1 more' rather than '1 mores' when one place is left", () => {
    const nine = { counts: { confirmed: 9, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10 };
    expect(publicHeadline({ ...nine, status: "filling" }).headline).toBe("1 more to lock");
  });

  it("never states how many players dropped", () => {
    // PublicMatch carries no drop history; a headline claiming one would be invented.
    const atRisk = { counts: { confirmed: 7, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status: "at_risk" as const };
    expect(publicHeadline(atRisk).headline).not.toMatch(/dropped/i);
  });

  it("drops the count rather than printing a zero when at or above threshold", () => {
    // The previous version of this test asserted "At risk — need 0 more", proving the
    // number never goes negative while locking in nonsense copy as intended behaviour.
    const over = { counts: { confirmed: 14, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status: "at_risk" as const };
    const exact = { counts: { confirmed: 10, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status: "at_risk" as const };
    expect(publicHeadline(over).headline).toBe("At risk");
    expect(publicHeadline(exact).headline).toBe("At risk");
  });

  it("says all places are filled when filling reaches threshold without locking", () => {
    // Reachable when the headcount is met but a required role is unclaimed, so this is
    // the likelier zero case rather than an edge case.
    const full = { counts: { confirmed: 10, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status: "filling" as const };
    expect(publicHeadline(full).headline).toBe("All places filled");
  });

  it("accepts a legitimate count containing a zero digit", () => {
    // Guards the guard. An unbounded /0/ would reject this, and a regex built from
    // literal control characters — which is what was here — would accept anything.
    const empty = { counts: { confirmed: 0, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status: "filling" as const };
    expect(publicHeadline(empty).headline).toBe("10 more to lock");
  });

  it("never prints a zero count in any headline", () => {
    const statuses = ["filling", "at_risk", "locked", "live", "cancelled", "completed", "settled", "draft"] as const;
    for (const status of statuses) {
      const full = { counts: { confirmed: 12, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10, status };
      expect(publicHeadline(full).headline).not.toMatch(/\b0\b/);
    }
  });
});

describe("thresholdSlots", () => {
  it("gives one slot per place needed", () => {
    expect(thresholdSlots({ counts: { confirmed: 8, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10 }))
      .toEqual({ filled: 8, total: 10, surplus: 0 });
  });

  it("caps the meter at the threshold and reports surplus separately", () => {
    // A locked match keeps taking players; the meter must not grow past its own scale.
    expect(thresholdSlots({ counts: { confirmed: 13, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10 }))
      .toEqual({ filled: 10, total: 10, surplus: 3 });
  });

  it("handles an empty match without producing negative slots", () => {
    expect(thresholdSlots({ counts: { confirmed: 0, expectedTurnout: null, guestsPending: 0, checkedIn: 0 }, minPlayers: 10 }))
      .toEqual({ filled: 0, total: 10, surplus: 0 });
  });
});

describe("showsReliabilityMark", () => {
  it("leaves no tier wording on the rendered roster except the top tier", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const marked = match.players.filter((player) => showsReliabilityMark(player.badge));
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.every((player) => player.badge === "always")).toBe(true);
  });
});
