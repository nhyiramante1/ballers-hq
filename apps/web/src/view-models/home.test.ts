import { describe, expect, it } from "vitest";
import type { MatchStatus, Rsvp } from "@campus-ball/shared";
import {
  homeCounts,
  homeSections,
  isFirstBallState,
  viewerRsvpCopy,
  type HomeMatch,
} from "./home";

const NOW = new Date("2026-08-14T12:00:00.000Z");

function match(
  overrides: Partial<HomeMatch> & { id: string; viewerRsvp?: Rsvp | null },
): HomeMatch {
  const { viewerRsvp = null, ...matchOverrides } = overrides;
  return {
    slug: `slug-${overrides.id}`,
    status: "filling" as MatchStatus,
    hostId: "user-host",
    venue: {
      id: "venue-1",
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.928627,
      lng: -85.58033,
      checkinRadiusM: 120,
    },
    kickoffAt: "2026-08-15T20:00:00.000Z",
    durationMin: 90,
    minPlayers: 10,
    maxPlayers: null,
    lockedAt: null,
    teamMode: "none",
    notes: null,
    counts: { confirmed: 6, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
    viewer: {
      isHost: false,
      rsvp: viewerRsvp,
      canCheckIn: false,
      hasCheckedIn: false,
      canRate: false,
    },
    ...matchOverrides,
  };
}

describe("home view model", () => {
  it("leads with the soonest match you are in, not the soonest match", () => {
    const sections = homeSections(
      [
        match({ id: "later-yours", kickoffAt: "2026-08-16T20:00:00.000Z", viewerRsvp: "in" }),
        match({ id: "sooner-unanswered", kickoffAt: "2026-08-15T20:00:00.000Z" }),
      ],
      NOW,
    );

    // The unanswered one kicks off first, and still does not lead: the question this
    // screen answers is "is there a ball on for me", not "what is next in the calendar".
    expect(sections.next?.id).toBe("later-yours");
    expect(sections.joinable.map((m) => m.id)).toEqual(["sooner-unanswered"]);
  });

  it("counts a conditional pledge and a waitlist place as yours", () => {
    const conditional = homeSections([match({ id: "c", viewerRsvp: "conditional" })], NOW);
    const waitlisted = homeSections([match({ id: "w", viewerRsvp: "waitlist" })], NOW);

    // Waitlist is promotion-pending, not a rejection — hiding it would lose the match the
    // reader is most likely wondering about.
    expect(conditional.next?.id).toBe("c");
    expect(waitlisted.next?.id).toBe("w");
  });

  it("keeps a match you said no to out of both lists", () => {
    const sections = homeSections([match({ id: "declined", viewerRsvp: "out" })], NOW);

    expect(sections.next).toBeNull();
    expect(sections.joinable).toEqual([]);
    expect(sections.alsoYours).toEqual([]);
    // Nothing to act on, so the first-ball panel is the honest state.
    expect(isFirstBallState(sections)).toBe(true);
  });

  it("drops finished and cancelled matches from every section", () => {
    for (const status of ["completed", "settled", "cancelled"] as const) {
      const sections = homeSections(
        [match({ id: "done", status, viewerRsvp: "in" }), match({ id: "open", status })],
        NOW,
      );
      expect(sections.next).toBeNull();
      expect(sections.joinable).toEqual([]);
    }
  });

  it("does not offer to join a match that has already kicked off", () => {
    const sections = homeSections(
      [
        match({ id: "started", status: "live", kickoffAt: "2026-08-14T11:00:00.000Z" }),
        match({ id: "past-filling", kickoffAt: "2026-08-14T11:00:00.000Z" }),
      ],
      NOW,
    );

    // "Join" is the wrong verb once it is under way; check-in owns that moment.
    expect(sections.joinable).toEqual([]);
  });

  it("orders each section soonest first", () => {
    const sections = homeSections(
      [
        match({ id: "third", kickoffAt: "2026-08-18T20:00:00.000Z" }),
        match({ id: "first", kickoffAt: "2026-08-15T20:00:00.000Z" }),
        match({ id: "second", kickoffAt: "2026-08-16T20:00:00.000Z" }),
      ],
      NOW,
    );

    expect(sections.joinable.map((m) => m.id)).toEqual(["first", "second", "third"]);
  });

  it("puts every other match of yours behind the leading one", () => {
    const sections = homeSections(
      [
        match({ id: "a", kickoffAt: "2026-08-15T20:00:00.000Z", viewerRsvp: "in" }),
        match({ id: "b", kickoffAt: "2026-08-16T20:00:00.000Z", viewerRsvp: "in" }),
        match({ id: "c", kickoffAt: "2026-08-17T20:00:00.000Z", viewerRsvp: "conditional" }),
      ],
      NOW,
    );

    expect(sections.next?.id).toBe("a");
    expect(sections.alsoYours.map((m) => m.id)).toEqual(["b", "c"]);
    expect(isFirstBallState(sections)).toBe(false);
  });

  it("never fabricates a turnout estimate, and never merges guests into confirmed", () => {
    const noHistory = homeCounts(
      match({ id: "x", counts: { confirmed: 8, guestsPending: 2, expectedTurnout: null, checkedIn: 0 } }),
    );
    expect(noHistory.likely).toBeNull();
    // 8 confirmed and 2 pending is never 10: an unapproved guest is not a place filled.
    expect(noHistory.confirmed).toBe("8");
    expect(noHistory.guests).toBe("2");

    const withHistory = homeCounts(
      match({ id: "y", counts: { confirmed: 8, guestsPending: 0, expectedTurnout: 6.4, checkedIn: 0 } }),
    );
    expect(withHistory.likely).toBe("~6");
    expect(withHistory.guests).toBeNull();
  });

  it("says what happens next for a waitlisted viewer rather than only naming the state", () => {
    expect(viewerRsvpCopy("waitlist")).toContain("automatically");
    const answers: Array<Rsvp | null> = ["in", "conditional", "out", "waitlist", null];
    // Every RSVP state has copy — a missing case would render an empty line on the card.
    expect(answers.map(viewerRsvpCopy).filter(Boolean)).toHaveLength(answers.length);
  });
});
