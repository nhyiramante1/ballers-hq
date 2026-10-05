import { MATCH_STATUS, type MatchStatus } from "@campus-ball/shared";
import { createMockApi } from "@campus-ball/shared/mock";
import { describe, expect, it } from "vitest";

import { assertGuestTapInAllowed } from "@/server/match/guest";
import {
  decideRsvp,
  deriveStatus,
  type MatchFacts,
  type PlayerFacts,
  type RoleFacts,
} from "@/server/match/state";
import { acceptsGuestTapIn, formatKickoff, inAppBrowserKind, isInAppBrowser, publicCountCopy, publicHeadline, publicRoleBlocker, publicRosters, showsReliabilityMark, thresholdSlots } from "./public-match";

const KICKOFF = new Date("2026-08-20T20:00:00.000Z");
const DURATION_MIN = 90;
const ENDS_AT = new Date(KICKOFF.getTime() + DURATION_MIN * 60_000);
const BEFORE = new Date(KICKOFF.getTime() - 60 * 60_000);
const DURING = new Date(KICKOFF.getTime() + 10 * 60_000);
const AFTER = new Date(ENDS_AT.getTime() + 60 * 60_000);

const facts = (overrides: Partial<MatchFacts> = {}): MatchFacts => ({
  publishedAt: new Date("2026-08-18T12:00:00.000Z"),
  cancelledAt: null,
  lockedAt: null,
  kickoffAt: KICKOFF,
  durationMin: DURATION_MIN,
  minPlayers: 2,
  maxPlayers: null,
  ratingsRevealedAt: null,
  ...overrides,
});

const confirmed = (count: number): PlayerFacts[] =>
  Array.from({ length: count }, () => ({ rsvp: "in" as const, isVerified: true }));

/** One set of server facts per status, so the agreement below is about a real match. */
const RSVP_SCENARIOS: Record<
  MatchStatus,
  { facts: MatchFacts; players: PlayerFacts[]; roles: RoleFacts[]; now: Date }
> = {
  draft: { facts: facts({ publishedAt: null }), players: [], roles: [], now: BEFORE },
  filling: { facts: facts(), players: confirmed(1), roles: [], now: BEFORE },
  locked: { facts: facts(), players: confirmed(2), roles: [], now: BEFORE },
  at_risk: { facts: facts({ lockedAt: BEFORE }), players: confirmed(1), roles: [], now: BEFORE },
  live: { facts: facts(), players: confirmed(2), roles: [], now: DURING },
  completed: { facts: facts(), players: confirmed(2), roles: [], now: AFTER },
  settled: { facts: facts({ ratingsRevealedAt: AFTER }), players: confirmed(2), roles: [], now: AFTER },
  cancelled: { facts: facts({ cancelledAt: BEFORE }), players: confirmed(2), roles: [], now: BEFORE },
};

describe("public match view model", () => {
  /**
   * The poster and the server, asked the same question about the same status.
   *
   * **This used to be the interesting test and is now a formality**, which is the point:
   * `acceptsGuestTapIn` and `assertGuestTapInAllowed` are the same declaration since the
   * consolidation, so they cannot disagree. Kept as a regression guard on the wiring —
   * if anybody re-inlines either side into its own list, this is what notices.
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

  /**
   * The check that still has teeth, and the reason consolidation did not remove the need
   * for a test here.
   *
   * `decideRsvp` decides over **facts** — published, cancelled, kickoff, duration — not
   * over a status name, so it is a genuinely independent rule and the shared predicate can
   * still drift from it. That is precisely how CV-34 happened: the screen's status list and
   * the server's fact-based window disagreed about `live`, in the window where dropping out
   * matters most.
   *
   * Each scenario asserts `deriveStatus` really produces the status it claims before the
   * agreement is asserted, or the comparison would be about a match in some other state.
   * Probed with `out`, the answer the server allows unconditionally inside the window.
   */
  it.each(MATCH_STATUS)("agrees with decideRsvp about answering a %s match", (status) => {
    const scenario = RSVP_SCENARIOS[status];
    expect(deriveStatus(scenario.facts, scenario.players, scenario.roles, scenario.now)).toBe(status);

    const server = decideRsvp(scenario.facts, scenario.players, "out", scenario.now, {
      isExistingConfirmed: false,
    });

    expect(acceptsGuestTapIn(status)).toBe(server.allowed);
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

  /**
   * **The same instant, read as two different wall clocks.** A single-zone assertion here
   * passed while the function ignored its own parameter and formatted in the constant --
   * proved by mutation, not assumed. Only a second zone can tell those apart, and this is the
   * surface that most needs it: the public poster is opened cold from a shared link by
   * someone who may be nowhere near the pitch.
   */
  it("formats kickoff in the squad timezone, not a fixed one", () => {
    const kickoff = "2026-08-15T20:00:00.000Z";
    expect(formatKickoff(kickoff, "America/Detroit").toUpperCase()).toContain("4:00 PM");
    expect(formatKickoff(kickoff, "Africa/Accra").toUpperCase()).toContain("8:00 PM");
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

describe("isInAppBrowser", () => {
  // Each string below is the WebView's own real UA — not invented — for exactly the app
  // named, so this pins the actual signature rather than a guess at one.
  const IOS_SNAPCHAT =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Mobile/15E148 Snapchat/12.79.0.38 (like Safari/604.1)";
  const IOS_INSTAGRAM =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Mobile/15E148 Instagram 302.0.0.23.114";
  const IOS_FACEBOOK =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.0;]";
  const ANDROID_TIKTOK =
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 " +
    "Chrome/122.0.0.0 Mobile Safari/537.36 BytedanceWebview/d8a21c6";
  const IOS_LINE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Mobile/15E148 Line/13.7.0";
  const ANDROID_WECHAT =
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 " +
    "Chrome/122.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.30";
  const IOS_SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
  const ANDROID_CHROME =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/122.0.0.0 Mobile Safari/537.36";

  it("catches every sandboxed browser this row exists for, the owner's report among them", () => {
    for (const ua of [IOS_SNAPCHAT, IOS_INSTAGRAM, IOS_FACEBOOK, ANDROID_TIKTOK, IOS_LINE, ANDROID_WECHAT]) {
      expect(isInAppBrowser(ua)).toBe(true);
    }
  });

  it("leaves a real browser alone, on both platforms the app ships for", () => {
    expect(isInAppBrowser(IOS_SAFARI)).toBe(false);
    expect(isInAppBrowser(ANDROID_CHROME)).toBe(false);
  });

  it("fails closed when there is no header to read", () => {
    // A missing user agent shows no banner rather than throwing — the fallback is a
    // courtesy sentence, not a gate anything depends on.
    expect(isInAppBrowser(null)).toBe(false);
  });

  /** Owner, 2026-10-05: only Snapchat gets the arrow, because only its toolbar position is known. */
  it("names Snapchat apart from the other in-app browsers", () => {
    expect(inAppBrowserKind(IOS_SNAPCHAT)).toBe("snapchat");
    for (const ua of [IOS_INSTAGRAM, IOS_FACEBOOK, ANDROID_TIKTOK, IOS_LINE, ANDROID_WECHAT]) {
      expect(inAppBrowserKind(ua)).toBe("other");
    }
    expect(inAppBrowserKind(IOS_SAFARI)).toBeNull();
    expect(inAppBrowserKind(ANDROID_CHROME)).toBeNull();
    expect(inAppBrowserKind(null)).toBeNull();
  });
});
