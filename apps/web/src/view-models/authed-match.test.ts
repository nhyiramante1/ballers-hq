import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";
import { describe, expect, it } from "vitest";

import { authedMatchSummary } from "./authed-match";

const player = (overrides: Partial<MatchPlayer> & { id: string }): MatchPlayer => ({
  userId: `user-${overrides.id}`,
  displayName: `Player ${overrides.id}`,
  avatarUrl: null,
  rsvp: "in",
  rsvpAt: "2026-08-16T12:00:00.000Z",
  source: "app",
  isVerified: true,
  checkedInAt: null,
  attendance: "unknown",
  team: null,
  badge: "new",
  ...overrides,
});

const match = (overrides: Partial<MatchDetail> = {}): MatchDetail => ({
  id: "match-1",
  slug: "slug-1",
  status: "filling",
  hostId: "user-host",
  venue: { id: "v", name: "Phi Chi Field", area: "Calvin University", lat: 42.9, lng: -85.5, checkinRadiusM: 120 },
  kickoffAt: "2026-08-20T20:00:00.000Z",
  durationMin: 90,
  minPlayers: 10,
  maxPlayers: null,
  lockedAt: null,
  teamMode: "none",
  notes: null,
  counts: { confirmed: 1, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
  viewer: { isHost: false, rsvp: null, canCheckIn: false, hasCheckedIn: false, canRate: false },
  players: [],
  roles: [],
  ...overrides,
});

describe("authedMatchSummary", () => {
  it.each(["filling", "locked", "at_risk"] as const)("lets you answer while %s", (status) => {
    expect(authedMatchSummary(match({ status })).answerable).toBe(true);
  });

  it.each(["draft", "live", "completed", "settled", "cancelled"] as const)(
    "closes answering once the server would refuse it: %s",
    (status) => {
      const summary = authedMatchSummary(match({ status }));
      expect(summary.answerable).toBe(false);
      // A closed state must say why. An absent control with no sentence is the shape
      // this project rejects — it reads as broken rather than finished.
      expect(summary.closedReason).not.toBe("");
    },
  );

  /**
   * The invariant the product rests on, on a new surface.
   *
   * A guest who has tapped in is `isVerified: false` until a host approves them. CB-12
   * established that field means "a host approved a tap-in", not "has an account". Counting
   * them here would tell the host a number they will act on and that is not true.
   */
  it("excludes an unapproved guest from the squad list", () => {
    const summary = authedMatchSummary(match({
      players: [
        player({ id: "a" }),
        player({ id: "b", source: "web_guest", isVerified: false }),
      ],
    }));

    expect(summary.confirmedPlayers.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("excludes somebody who answered out", () => {
    const summary = authedMatchSummary(match({
      players: [player({ id: "a" }), player({ id: "b", rsvp: "out" })],
    }));

    expect(summary.confirmedPlayers.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("counts a conditional answer, because the threshold does", () => {
    const summary = authedMatchSummary(match({
      players: [player({ id: "a", rsvp: "conditional" })],
    }));

    expect(summary.confirmedPlayers.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("names every status rather than falling through to a blank label", () => {
    for (const status of ["draft", "filling", "locked", "at_risk", "live", "completed", "settled", "cancelled"] as const) {
      expect(authedMatchSummary(match({ status })).statusLabel).not.toBe("");
    }
  });
});
