import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";
import { describe, expect, it } from "vitest";

import { authedMatchSummary } from "./authed-match";
import {
  decideRsvp,
  deriveStatus,
  type MatchFacts,
  type PlayerFacts,
  type RoleFacts,
} from "@/server/match/state";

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
  lineupSlot: null,
  badge: "new",
  ...overrides,
});

const match = (overrides: Partial<MatchDetail> = {}): MatchDetail => ({
  id: "match-1",
  slug: "slug-1",
  status: "filling",
  squad: { id: "squad-1", name: "Calvin Ballers", timezone: "America/Detroit", crest: null },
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
  ratingReceived: null,
  lineup: { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: "green", b: "white" } },
  viewer: { isHost: false, rsvp: null, canCheckIn: false, hasCheckedIn: false, canRate: false, attendance: "unknown", ratingsGiven: [] },
  players: [],
  roles: [],
  ...overrides,
});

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
const SCENARIOS: Record<
  MatchDetail["status"],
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

const ALL_STATUSES = Object.keys(SCENARIOS) as MatchDetail["status"][];

describe("authedMatchSummary", () => {
  /**
   * The screen and the server, asked the same question about the same match.
   *
   * **Written as an agreement rather than a second list of statuses**, because a list is
   * how this drifted in the first place: `answerable` was `filling | locked | at_risk`
   * while `decideRsvp` refuses nothing until `matchEndsAt`, so a `live` match was
   * answerable on the server and closed on screen. A literal list can only ever restate
   * whatever the implementation already believes; this fails the moment the two disagree,
   * in either direction, including for a status added later.
   *
   * Probed with `out` deliberately. It is the answer the server allows unconditionally
   * inside the window — `state.ts:147`, on the grounds that somebody realising at kickoff
   * that they cannot make it should still be able to say so, because that frees a waitlist
   * place instead of reading as a no-show. It is also the answer this route was silently
   * refusing.
   */
  it.each(ALL_STATUSES)("agrees with the server about answering a %s match", (status) => {
    const scenario = SCENARIOS[status];
    // The scenario has to produce the status it claims, or the agreement below is being
    // asserted about a match in some other state entirely.
    expect(deriveStatus(scenario.facts, scenario.players, scenario.roles, scenario.now)).toBe(status);

    const server = decideRsvp(scenario.facts, scenario.players, "out", scenario.now, {
      isExistingConfirmed: false,
    });

    expect(authedMatchSummary(match({ status })).answerable).toBe(server.allowed);
  });

  it.each(["filling", "locked", "at_risk", "live"] as const)("lets you answer while %s", (status) => {
    expect(authedMatchSummary(match({ status })).answerable).toBe(true);
  });

  it.each(["draft", "completed", "settled", "cancelled"] as const)(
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
