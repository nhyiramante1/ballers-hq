import { describe, expect, it } from "vitest";
import { createFixtureState, createReviewFixtureState, createMockApi, FIXTURE_ANCHOR } from "./index";

/**
 * CB-29. The demo world used to be five hardcoded instants, and on 2026-08-15 the first of
 * them went into the past — so mock mode rendered a "next match" that had already kicked
 * off, permanently, because a fixed date only ever recedes.
 *
 * **These assert the property, not the dates.** Pinning the new instants would rebuild the
 * thing that broke: a test that says "the kickoff is 2026-08-15T20:00Z" passes right up
 * until the day it matters and then fails for the wrong reason. What has to stay true is
 * relational — the first kickoff is ahead of the anchor, and history is behind it.
 */
describe("fixture clock", () => {
  it("puts the first kickoff ahead of whatever anchor it is given", () => {
    for (const anchor of [
      FIXTURE_ANCHOR,
      new Date("2027-03-01T09:00:00.000Z"),
      new Date("2031-11-20T23:45:00.000Z"),
    ]) {
      const state = createFixtureState(anchor);
      const kickoffs = state.matches.map((match) => new Date(match.kickoffAt).getTime());

      expect(Math.min(...kickoffs)).toBeGreaterThan(anchor.getTime());
      expect(state.now.getTime()).toBe(anchor.getTime());
    }
  });

  it("keeps every played match behind the anchor", () => {
    const anchor = new Date("2029-06-04T12:00:00.000Z");
    const state = createFixtureState(anchor);

    // Reliability is computed over these; a history entry in the future would be a match
    // someone is recorded as having turned up to before it happened.
    const played = state.players.flatMap((player) => player.history);
    expect(played.length).toBeGreaterThan(0);
    for (const outcome of played) {
      expect(outcome.kickoffAt.getTime()).toBeLessThan(anchor.getTime());
    }
  });

  it("locks a match before its own kickoff", () => {
    const anchor = new Date("2028-01-09T06:00:00.000Z");
    const state = createFixtureState(anchor);

    /**
     * **`lockedAt` has to move *with* the anchor, and "before kickoff" does not say that.**
     * The first version of this test asserted only `lockedAt < kickoffAt`, and a
     * mutation-check caught it: restoring the old hardcoded `2026-08-12T14:00:00.000Z`
     * still passes against a 2028 kickoff, because a fossil is trivially earlier than
     * everything. That is precisely the trap CB-29's brief named — a match locked years
     * before it was played — and the assertion written to catch it could not.
     *
     * A week is the widest gap that is still a plausible demo state.
     */
    const WEEK = 7 * 24 * 60 * 60 * 1_000;
    const locked = state.matches.filter((match) => match.lockedAt !== null);
    expect(locked.length).toBeGreaterThan(0);
    for (const match of locked) {
      const lockedAt = new Date(match.lockedAt ?? "").getTime();
      const kickoffAt = new Date(match.kickoffAt).getTime();
      expect(lockedAt).toBeLessThan(kickoffAt);
      expect(kickoffAt - lockedAt).toBeLessThan(WEEK);
    }
  });

  /**
   * The compatibility guarantee that let this land without editing a single existing test:
   * called bare, the fixtures are exactly what they always were.
   */
  it("is unchanged when called with no anchor", () => {
    expect(createFixtureState()).toEqual(createFixtureState(FIXTURE_ANCHOR));
    expect(createFixtureState().now.toISOString()).toBe("2026-08-12T15:00:00.000Z");
  });

  it("gives the running review a visible squad switcher and full generated lineup", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    /**
     * **Picked by size, not by position.** This has now drifted twice: it originally took the
     * first match carrying any lineup, then the first *locked* one — each time the fixtures moved
     * underneath it and it silently began asserting about a different match than the one it
     * names. "Full" is a property of the sheet, so select on that property rather than on an
     * ordering the fixtures are free to change.
     */
    const locked = state.matches.filter((match) => match.lockedAt !== null);
    const fullest = locked.reduce((best, match) =>
      match.players.length > best.players.length ? match : best);

    expect(state.squads).toHaveLength(5);
    // Every locked match has its teams picked — a locked match with no lineup is the empty-pitch
    // state, and the demo must not land on one.
    expect(locked.every((match) => match.lineup.generated)).toBe(true);
    /**
     * The hero squad match: seven a side, both formations placed (owner, 2026-09-15: four a side was
     * too few) — and, since 2026-09-22, **two Riverside players on the bench**, because the owner
     * asked to see nine confirmed in a seven-a-side. Exactly the two benched ones have neither a
     * team nor a slot, matching the persisted production representation.
     */
    expect(fullest.players).toHaveLength(16);
    expect(fullest.awaySquad).not.toBeNull();
    const benched = fullest.players.filter((player) => player.lineupSlot === null);
    expect(benched).toHaveLength(2);
    expect(benched.every((player) => player.team === null)).toBe(true);
    expect(fullest.players.filter((player) => player.lineupSlot !== null)
      .every((player) => player.team !== null)).toBe(true);
    expect(benched.every((player) => player.squadId === fullest.squad.id)).toBe(true);
    expect(benched.every((player) => player.rsvp === "in")).toBe(true);
  });

  /**
   * **The demo must not open on an empty pitch — owner's call 2026-08-26.** The two soonest
   * matches carried no lineup, so the first thing anybody browsing the demo saw on the app's best
   * screen was "Lineup not ready". Provisional rather than locked, because they are still filling
   * and a lineup before lock is a real product state.
   */
  /**
   * **The demo must not open on an empty pitch — owner's call 2026-08-26.**
   *
   * **The ordering here is the point of the test, and the first version got it wrong.** It sorted
   * by kickoff and asserted about the soonest match — but `orderMatches` sorts by *status
   * priority* first (`locked` = 2 outranks `filling` = 3) and only then by kickoff, so the card
   * the squad tab actually shows is the first **locked** match, not the soonest one. Sorting the
   * convenient way meant the test passed while the screen it describes still greeted every
   * visitor with "Lineup not ready".
   *
   * The priorities are duplicated rather than imported because `orderMatches` lives in
   * `apps/mobile` and this package cannot reach it. That is a real risk of drift, so it is
   * deliberately narrowed to the two ranks this assertion turns on, with the reason written down.
   */
  it("opens the demo on a pitch with the squad on it", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const rank = (status: string) => (status === "live" ? 0 : status === "at_risk" ? 1 : status === "locked" ? 2 : 3);
    const landing = [...state.matches].sort((left, right) =>
      rank(left.status) - rank(right.status) || left.kickoffAt.localeCompare(right.kickoffAt))[0];

    expect(landing?.lineup.generated).toBe(true);
    const verified = landing?.players.filter((player) => player.isVerified) ?? [];
    expect(verified.length).toBeGreaterThan(0);
    // Bench players have neither a team nor a slot. What matters here is that every drawn player
    // has both, so the demo never opens on an empty pitch.
    const drawn = verified.filter((player) => player.lineupSlot !== null);
    expect(drawn.every((player) => player.team !== null)).toBe(true);
    expect(drawn.length).toBeGreaterThanOrEqual(14);
  });

  /**
   * The automatic/manual decision still has somewhere to be demonstrated. It used to be the match
   * the demo landed on, which is what made "Lineup not ready" the first thing anybody saw; moving
   * it to a filling match keeps the screen reachable without it being the front door.
   */
  it("still demonstrates the build-a-lineup choice, one tap in", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const withoutLineup = state.matches.filter((match) => !match.awaySquad && !match.lineup.generated);

    expect(withoutLineup).toHaveLength(1);
    // Filling, not locked: opening it offers "Start a provisional lineup" with both routes.
    expect(withoutLineup[0]?.status).toBe("filling");
    expect(withoutLineup[0]?.lockedAt).toBeNull();
  });
});

/**
 * **Owner, 2026-09-15: four upcoming matches, each a different state, with a squad match as the hero;
 * one completed squad match and one completed in-squad match under Recent.**
 */
describe("review demo world shape", () => {
  it("has five distinct upcoming states and two recent matches", () => {
    const anchor = new Date("2028-01-09T06:00:00.000Z");
    const state = createReviewFixtureState(anchor);
    const upcoming = state.matches.filter((match) => new Date(match.kickoffAt) > anchor);
    const recent = state.matches.filter((match) => new Date(match.kickoffAt) <= anchor);
    /**
     * **Five, which is the ceiling the owner set, not a drift back toward seven.** The fifth is the
     * organiser fixture, and it earns the row on the owner's own terms — *each showing a different
     * state* — because it is the only one where the viewer's squad is **asked** by a neutral rather
     * than asking. Nothing else in the world reaches the organiser invitation card.
     */
    expect(upcoming).toHaveLength(5);
    expect(recent).toHaveLength(2);
    expect(upcoming.filter((match) => match.awaySquad && match.opponentResponse?.status === "accepted")).toHaveLength(1);
    // A challenge, which an organiser fixture is not: both have a pending opponent, and only the
    // challenge has somebody on the other side who did the challenging.
    expect(upcoming.filter((match) =>
      match.opponentResponse?.status === "pending" && !match.organizerId)).toHaveLength(1);
    expect(upcoming.filter((match) => match.opponentName)).toHaveLength(1);
    expect(recent.filter((match) => match.awaySquad)).toHaveLength(1);
  });

  /**
   * The organiser fixture's shape is the point of it, so it is asserted rather than assumed: no
   * roster (draft refuses check-in), no settings (a neutral sets no minimum for anybody), and a
   * host who plays for neither side.
   */
  it("carries one organiser fixture that nobody has answered", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const organised = state.matches.filter((match) => match.organizerId);
    expect(organised).toHaveLength(1);
    const [fixture] = organised;
    expect(fixture?.homeSquadResponse?.status).toBe("pending");
    expect(fixture?.opponentResponse?.status).toBe("pending");
    expect(fixture?.squadMatchSettings).toBeNull();
    expect(fixture?.players).toHaveLength(0);
    expect(fixture?.players.some((row) => row.userId === fixture?.hostId)).toBe(false);
  });

  it("seats every placed keeper who prefers goal, and never an outfield-only player, on squad sides", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    for (const match of state.matches.filter((row) => row.awaySquad && row.lineup.generated)) {
      for (const row of match.players.filter((player) => player.lineupSlot?.position === "gk")) {
        const profile = state.players.find((player) => player.id === row.userId);
        expect(profile?.positions).toContain("gk");
      }
    }
  });
});

describe("review squad-match demo world", () => {
  const anchor = new Date("2030-03-01T12:00:00.000Z");

  it("offers multiple named public opponents made from existing demo people", async () => {
    const state = createReviewFixtureState(anchor);
    const api = createMockApi(state);
    /**
     * Each opponent has a distinct first word. The demo used to field "Riverside Rovers" against
     * the viewer's own "Riverside FC", which the owner could not tell apart on the match screen.
     */
    for (const query of ["Knollcrest", "Northgate", "Lakeshore"]) {
      const results = await api.searchSquadOpponents(state.squads[0]!.id, query);
      expect(results).toHaveLength(1);
      expect(results[0]!.crest).not.toBeNull();
    }
    expect(new Set(state.squads.map((squad) => squad.id)).size).toBe(state.squads.length);
    for (const squad of state.squads) {
      expect(squad.memberIds).toContain(squad.createdBy);
      expect(squad.memberIds.every((id) => state.players.some((player) => player.id === id))).toBe(true);
    }
  });

  it.each(["accept", "decline"] as const)("demo account can %s the incoming invitation", async (action) => {
    const state = createReviewFixtureState(anchor);
    const match = state.matches.find((row) => row.slug === "review-squad-incoming")!;
    const away = state.squads.find((row) => row.id === match.awaySquad?.id)!;
    expect(away.createdBy).toBe(state.currentUserId);
    expect(away.memberIds).toContain(state.currentUserId);
    expect(match.hostId).not.toBe(state.currentUserId);
    expect(new Date(match.kickoffAt).getTime()).toBeGreaterThan(anchor.getTime());
    const api = createMockApi(state);
    expect((await api.getMatch(match.id)).viewer.canRespondForAwaySquad).toBe(true);
    // The seeded invitation now carries item 10 settings, so accepting chooses the away number as it does for real.
    const response = action === "accept"
      ? await api.acceptSquadMatch(match.id, { awayMinPlayers: 5 })
      : await api.declineSquadMatch(match.id);
    expect(response.opponentResponse?.status).toBe(action === "accept" ? "accepted" : "declined");
  });

  it("exposes upcoming and completed accepted matches with valid persisted memberships", async () => {
    const state = createReviewFixtureState(anchor);
    const api = createMockApi(state);
    for (const slug of ["review-squad-upcoming", "review-squad-completed"]) {
      const match = state.matches.find((row) => row.slug === slug)!;
      const detail = await api.getMatch(match.id);
      expect(detail.opponentResponse?.status).toBe("accepted");
      expect(detail.players.some((row) => row.squadId === detail.squad.id)).toBe(true);
      expect(detail.players.some((row) => row.squadId === detail.awaySquad?.id)).toBe(true);
      for (const row of detail.players) {
        expect(state.squads.find((squad) => squad.id === row.squadId)?.memberIds).toContain(row.userId);
      }
      if (slug.endsWith("completed")) {
        expect(detail.status).toBe("completed");
        expect(new Date(detail.kickoffAt).getTime() + detail.durationMin * 60_000).toBeLessThan(anchor.getTime());
      } else expect(new Date(detail.kickoffAt).getTime()).toBeGreaterThan(anchor.getTime());
    }
  });

  it("shows exactly one opted-in opponent on the completed squad-match rating surface", async () => {
    const state = createReviewFixtureState(anchor);
    const match = state.matches.find((row) => row.slug === "review-squad-completed")!;
    const detail = await createMockApi(state).getMatch(match.id);
    const opponents = detail.players.filter((player) =>
      player.squadId === detail.awaySquad?.id && player.showAsRatingCandidateToViewer === true);

    expect(detail.viewer.canRate).toBe(true);
    expect(opponents).toHaveLength(1);
    expect(state.players.find((player) => player.id === opponents[0]?.userId)?.allowCrossSquadRatings)
      .toBe(true);
  });

  it("includes an upcoming off-app opponent in demo list and detail data", async () => {
    const state = createReviewFixtureState(anchor);
    const api = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === "review-off-app-upcoming")!;
    const listed = (await api.listMatches()).find((row) => row.id === seeded.id);
    const detail = await api.getMatch(seeded.id);

    expect(new Date(seeded.kickoffAt).getTime()).toBeGreaterThan(anchor.getTime());
    expect(listed?.opponentName).toBe("Eastside Rovers");
    expect(detail).toMatchObject({ opponentName: "Eastside Rovers", awaySquad: null });
    expect(detail.lineup.generated).toBe(true);
  });
});
