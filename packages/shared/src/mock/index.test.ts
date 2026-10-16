import { describe, expect, it } from "vitest";

import { TIMEZONE } from "../config";

import {
  createMatchInput,
  matchDetailSchema,
  matchSummarySchema,
  playerSummarySchema,
  publicMatchSchema,
  transferHostInput,
  venueSchema,
} from "../contract";
import { acceptsMatchActions } from "../match-rules";
import { MATCH_STATUS } from "../types";
import { ApiClientError, createFixtureState, createMockApi, createReviewFixtureState } from "./index";

async function expectCode(promise: Promise<unknown>, code: ApiClientError["code"]): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

describe("mock match API", () => {
  it("carries only the persisted reveal timestamp through detail and summary", async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00Z'));
    const match = state.matches.find(row => row.slug === 'review-squad-completed')!;
    const api = createMockApi(state);
    expect((await api.getMatch(match.id)).ratingsRevealedAt).toBeNull();
    const actual = '2030-03-01T11:59:37Z';
    state.ratingsRevealedAt[match.id] = actual;
    const revealedApi = createMockApi(state);
    expect((await revealedApi.getMatch(match.id)).ratingsRevealedAt).toBe(actual);
    expect((await revealedApi.listMatches()).find(row => row.id === match.id)?.ratingsRevealedAt).toBe(actual);
  });
  it.each([[0, "present"], [59_000, "present"], [59_999, "present"], [60_000, "late"]] as const)(
    "classifies a mock check-in at kickoff + %s ms as %s", async (offset, attendance) => {
      const state = createFixtureState();
      const match = state.matches[0]!;
      const api = createMockApi(state);
      api.advanceTo(new Date(Date.parse(match.kickoffAt) + offset));
      const detail = await api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 });
      expect(detail.viewer.attendance).toBe(attendance);
      expect(detail.players.find(row => row.userId === state.currentUserId)?.attendance).toBe(attendance);
    },
  );
  it("projects only the received count while the demo window is open, then hides it on reveal", async () => {
    const state = createReviewFixtureState(new Date("2030-03-01T12:00:00Z"));
    const played = state.matches.find((match) => match.slug === "review-squad-completed")!;
    const api = createMockApi(state);
    expect((await api.getMatch(played.id)).viewer.ratingsReceivedCount).toBe(2);
    expect((await api.listMatches()).find((row) => row.id === played.id)?.viewer.ratingsReceivedCount).toBe(2);
    const alreadyRevealed = state.matches.find((match) => state.ratingsRevealedAt[match.id] !== undefined)!;
    expect((await api.getMatch(alreadyRevealed.id)).viewer).toMatchObject({ canRate: false, ratingsReceivedCount: null });
    state.ratingsRevealedAt[played.id] = state.now.toISOString();
    // The API owns a cloned state, so construct a new client for the revealed snapshot.
    expect((await createMockApi(state).getMatch(played.id)).viewer.ratingsReceivedCount).toBeNull();
  });
  it("scopes Recommended venues to the viewer's squad timezone and leaves no-squad discovery unchanged", async () => {
    const londonState = createFixtureState();
    for (const squad of londonState.squads) {
      squad.memberIds = squad.memberIds.filter(userId => userId !== londonState.currentUserId);
    }
    londonState.squads[0]!.memberIds.push(londonState.currentUserId);
    londonState.squads[0]!.timezone = "Europe/London";
    londonState.squads[0]!.createdBy = londonState.currentUserId;
    londonState.squads[0]!.memberRoles = { [londonState.currentUserId]: "owner" };
    const londonApi = createMockApi(londonState);
    await expect(londonApi.listVenues()).resolves.toEqual([]);
    await londonApi.createSquadVenue(londonState.squads[0]!.id, {
      name: "London Training Ground",
      lat: 51.5074,
      lng: -0.1278,
      source: "pin",
    });
    await expect(londonApi.listVenues()).resolves.toEqual([
      expect.objectContaining({ name: "London Training Ground", squadId: londonState.squads[0]!.id }),
    ]);

    const noSquadState = createFixtureState();
    for (const squad of noSquadState.squads) {
      squad.memberIds = squad.memberIds.filter(userId => userId !== noSquadState.currentUserId);
    }
    await expect(createMockApi(noSquadState).listVenues()).resolves.toHaveLength(3);

    await expect(createMockApi(createFixtureState()).listVenues()).resolves.toHaveLength(3);
  });

  it("creates and edits an ordinary title and notes through the public API seam", async () => {
    const state = createFixtureState();
    const api = createMockApi(state);
    const existing = state.matches[0]!;

    const updated = await api.updateMatchDetails(existing.id, {
      title: "Friday under the lights",
      notes: "Bring the orange bibs.",
    });

    expect(updated).toMatchObject({ title: "Friday under the lights", notes: "Bring the orange bibs." });
    expect((await api.listMatches()).find((match) => match.id === existing.id)).toMatchObject({
      title: "Friday under the lights", notes: "Bring the orange bibs.",
    });
    await expectCode(api.updateMatchDetails(existing.id, {
      title: "Friday match", notes: "This is a shit plan",
    }), "validation_failed");
    expect((await api.getMatch(existing.id)).notes).toBe("Bring the orange bibs.");
  });

  it("keeps an off-app label through create, list and read without an away identity", async () => {
    const state = createFixtureState();
    const api = createMockApi(state);
    const [venue] = await api.listVenues();
    if (!venue) throw new Error("Missing venue");
    const request = createMatchInput.parse({ venueId: venue.id, kickoffAt: "2026-10-01T20:00:00Z", minPlayers: 4, opponentName: "  Northside FC  " });
    const created = await api.createMatch(request);
    expect(created.opponentName).toBe("Northside FC");
    expect((await api.getMatch(created.id)).awaySquad).toBeNull();
    expect((await api.getMatch(created.id)).viewer.canReportResult).toBe(false);
    expect((await api.listMatches()).find(row => row.id === created.id)?.opponentName).toBe("Northside FC");
  });

  it("defaults a minimal match to auto-balance with no required role", () => {
    const parsed = createMatchInput.parse({
      venueId: "30000000-0000-4000-8000-000000000001",
      kickoffAt: "2026-10-01T20:00:00Z",
      minPlayers: 4,
    });

    expect(parsed).toMatchObject({ teamMode: "auto", requiredRoles: [] });
  });

  it("keeps the seeded off-app sheet and regeneration wholly on the home side", async () => {
    const state = createReviewFixtureState(new Date("2030-03-01T12:00:00.000Z"));
    const matchId = state.matches.find((row) => row.slug === "review-off-app-upcoming")?.id;
    if (!matchId) throw new Error("Missing off-app review fixture");
    const api = createMockApi(state);
    const before = await api.getMatch(matchId);
    const confirmed = before.players.filter((row) => row.isVerified && row.rsvp === "in");
    expect(confirmed).toHaveLength(8);
    expect(confirmed.every((row) => row.team === "a" && row.lineupSlot !== null)).toBe(true);

    await api.generateLineup(matchId, { expectedRevision: before.lineup.revision });
    const after = await api.getMatch(matchId);
    expect(after.lineup.revision).toBe(before.lineup.revision + 1);
    expect(after.players.filter((row) => row.team === "a")).toHaveLength(confirmed.length);
    expect(after.players.filter((row) => row.team === "b")).toHaveLength(0);

    const saved = after.players.flatMap((row) => row.team && row.lineupSlot
      ? [{ playerId: row.id, team: row.team, slot: row.lineupSlot }] : []);
    const moved = saved.map((row, index) => index === 0 ? { ...row, team: "b" as const } : row);
    await expectCode(api.saveLineup(matchId, { expectedRevision: after.lineup.revision,
      assignments: moved }), "lineup_conflict");
    expect((await api.getMatch(matchId)).lineup.revision).toBe(after.lineup.revision);
  });

  it("still balances a no-opponent ordinary fixture into two teams", async () => {
    const state = createFixtureState();
    const matchId = state.matches[0]?.id;
    if (!matchId) throw new Error("Missing ordinary fixture");
    const api = createMockApi(state);
    const before = await api.getMatch(matchId);
    await api.generateLineup(matchId, { expectedRevision: before.lineup.revision });
    const after = await api.getMatch(matchId);
    expect(after.players.filter((row) => row.team === "a").length).toBeGreaterThan(0);
    expect(after.players.filter((row) => row.team === "b").length).toBeGreaterThan(0);
  });
  it("keeps every fixture within the frozen API contract", async () => {
    const api = createMockApi();
    const summaries = await api.listMatches();
    const players = await api.listPlayers();

    for (const player of players) {
      expect(playerSummarySchema.safeParse(player).success).toBe(true);
    }
    for (const match of summaries) {
      expect(matchSummarySchema.safeParse(match).success).toBe(true);
      expect(matchDetailSchema.safeParse(await api.getMatch(match.id)).success).toBe(true);
      expect(publicMatchSchema.safeParse(await api.getPublicMatch(match.slug)).success).toBe(true);
    }
  });

  it("keeps viewer-relative state on summaries instead of throwing it away", async () => {
    const api = createMockApi();
    const summary = (await api.listMatches())[0];
    if (!summary) throw new Error("Missing fixture match");
    const detail = await api.getMatch(summary.id);

    expect(matchSummarySchema.parse(summary).viewer).toEqual(detail.viewer);
  });

  it("excludes unverified guests from confirmed while listing them as pending", async () => {
    const api = createMockApi();
    const match = await api.getPublicMatch("friday-fill");

    expect(match.counts.confirmed).toBe(6);
    expect(match.counts.guestsPending).toBe(1);
  });

  it("counts a conditional RSVP toward the threshold", async () => {
    const api = createMockApi();
    const matchSummary = (await api.listMatches()).find((match) => match.slug === "one-more");
    if (!matchSummary) throw new Error("Missing one-short fixture");
    const match = await api.getMatch(matchSummary.id);

    expect(match.players.some((player) => player.rsvp === "conditional")).toBe(true);
    expect(match.counts.confirmed).toBe(9);
  });

  it("throws match_cancelled when RSVPing to a cancelled match", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.status = "cancelled";

    await expectCode(createMockApi(state).setRsvp(match.id, { rsvp: "in" }), "match_cancelled");
  });

  /**
   * The mock and the rule the server implements, over every status.
   *
   * **Nothing pinned this before, which is why it was wrong for months in two directions
   * at once.** The mock refused `live`, catalogued as CB-22, and separately *accepted* a
   * `draft` that `decideRsvp` refuses — and the whole test suite passed while both were
   * true, because the mock was only ever asserted against the cases somebody had thought
   * to write down. A module whose only counterparty is itself needs a rule to answer to.
   *
   * Iterated over the domain vocabulary rather than a list, so a status added later is
   * covered here without anyone remembering.
   */
  it.each(MATCH_STATUS)("accepts an RSVP on a %s match exactly when the rule does", async (status) => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.status = status;
    match.maxPlayers = null;

    const result = await createMockApi(state).setRsvp(match.id, { rsvp: "out" })
      .then(() => "allowed" as const, () => "refused" as const);

    expect(result).toBe(acceptsMatchActions(status) ? "allowed" : "refused");
  });

  it("keeps an ordinary overflow player confirmed for the bench", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.maxPlayers = match.players.filter((player) => player.isVerified).length;
    state.currentUserId = state.players[13]?.id ?? "";

    const result = await createMockApi(state).setRsvp(match.id, { rsvp: "in" });
    expect(result.players.find((player) => player.userId === state.currentUserId))
      .toMatchObject({ rsvp: "in", team: null, lineupSlot: null });
  });

  it("keeps a typed off-app opponent's overflow player confirmed on the bench", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.opponentName = "Northside FC";
    match.maxPlayers = match.players.filter((player) => player.isVerified).length;
    state.currentUserId = state.players[13]?.id ?? "";

    const result = await createMockApi(state).setRsvp(match.id, { rsvp: "in" });
    expect(result.players.find((player) => player.userId === state.currentUserId))
      .toMatchObject({ rsvp: "in", team: null, lineupSlot: null });
  });

  it("absorbs a typed opponent's legacy waitlist on the next roster write without changing order", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.opponentName = "Northside FC";
    const legacy = match.players.find((player) => player.userId !== state.currentUserId && player.isVerified);
    if (!legacy) throw new Error("Missing legacy player");
    const originalOrder = "2026-08-01T12:00:00.000Z";
    legacy.rsvp = "waitlist";
    legacy.rsvpAt = originalOrder;

    const api = createMockApi(state);
    const result = await api.setRsvp(match.id, { rsvp: "conditional" });

    expect(result.players.find((player) => player.id === legacy.id))
      .toMatchObject({ rsvp: "in", rsvpAt: originalOrder });
    expect((await api.getMatch(match.id)).players.find((player) => player.id === legacy.id))
      .toMatchObject({ rsvp: "in", rsvpAt: originalOrder });
  });

  it("does not absorb a legacy waitlist on an unrelated role write", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.opponentName = "Northside FC";
    const legacy = match.players.find((player) => player.userId !== state.currentUserId && player.isVerified);
    const role = match.roles[0];
    if (!legacy || !role) throw new Error("Missing legacy player or role");
    legacy.rsvp = "waitlist";
    role.claimedBy = null;

    const result = await createMockApi(state).claimRole(match.id, { kind: role.kind });

    expect(result.players.find((player) => player.id === legacy.id)?.rsvp).toBe("waitlist");
  });

  it("does not absorb an unverified legacy waitlist on a roster write", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.opponentName = "Northside FC";
    const pending = match.players.find((player) => player.userId !== state.currentUserId);
    if (!pending) throw new Error("Missing pending player");
    pending.rsvp = "waitlist";
    pending.isVerified = false;

    const result = await createMockApi(state).setRsvp(match.id, { rsvp: "conditional" });

    expect(result.players.find((player) => player.id === pending.id)?.rsvp).toBe("waitlist");
  });

  it("throws role_already_claimed for a taken role", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    await expectCode(api.claimRole(match.id, { kind: "cones" }), "role_already_claimed");
  });

  it("throws outside_checkin_window before check-in opens", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    await expectCode(
      api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 5 }),
      "outside_checkin_window",
    );
  });

  it("throws already_checked_in on a second check-in", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");
    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));
    const input = { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 5 };

    await api.checkIn(match.id, input);
    await expectCode(api.checkIn(match.id, input), "already_checked_in");
  });

  it("refuses an accuracy fix broader than the venue radius", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");
    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));

    await expectCode(api.checkIn(match.id, {
      lat: match.venue.lat,
      lng: match.venue.lng,
      accuracyM: match.venue.checkinRadiusM + 1,
    }), "checkin_location_inaccurate");
  });

  it("reports that the mock's normal geofence verification was not skipped", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");
    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));

    await expect(api.checkIn(match.id, {
      lat: match.venue.lat,
      lng: match.venue.lng,
      accuracyM: 5,
    })).resolves.toMatchObject({ checkInVerificationSkipped: false });
  });

  it("keeps state within an instance", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    state.currentUserId = state.players[13]?.id ?? "";
    const api = createMockApi(state);

    await api.setRsvp(match.id, { rsvp: "conditional" });
    expect((await api.getMatch(match.id)).viewer.rsvp).toBe("conditional");
  });

  it("uses advanceTo to expose the check-in window through viewer state", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    expect((await api.getMatch(match.id)).viewer.canCheckIn).toBe(false);

    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));
    expect((await api.getMatch(match.id)).viewer.canCheckIn).toBe(true);
  });

  it("does not share state between mock instances", async () => {
    const firstState = createFixtureState();
    const match = firstState.matches[0];
    if (!match) throw new Error("Missing fixture match");
    firstState.currentUserId = firstState.players[13]?.id ?? "";
    const first = createMockApi(firstState);
    const second = createMockApi(firstState);

    await first.setRsvp(match.id, { rsvp: "in" });

    expect((await first.getMatch(match.id)).counts.confirmed).toBe(7);
    expect((await second.getMatch(match.id)).counts.confirmed).toBe(6);
  });
});

describe("mock squad reminders", () => {
  it("matches the server's thirty-minute cooldown boundary", async () => {
    const state = createFixtureState();
    const match = state.matches.find((candidate) => candidate.hostId === state.currentUserId);
    if (!match) throw new Error("Missing hosted fixture");
    match.status = "filling";
    match.lockedAt = null;
    match.kickoffAt = new Date(state.now.getTime() + 4 * 60 * 60_000).toISOString();
    match.minPlayers = Math.max(match.counts.confirmed + 2, match.minPlayers);
    const api = createMockApi(state);

    const result = await api.remindSquad(match.id, { squadId: match.squad.id });

    expect(new Date(result.nextAvailableAt).getTime()).toBe(state.now.getTime() + 30 * 60_000);
    await expectCode(api.remindSquad(match.id, { squadId: match.squad.id }), "rate_limited");
    api.advanceTo(new Date(state.now.getTime() + 30 * 60_000));
    await expect(api.remindSquad(match.id, { squadId: match.squad.id })).resolves.toEqual({
      nextAvailableAt: new Date(state.now.getTime() + 60 * 60_000).toISOString(),
    });
  });

  it.each(["draft", "cancelled", "live", "completed", "settled"] as const)(
    "does not advertise or send a reminder for a %s match",
    async (status) => {
      const state = createFixtureState();
      const match = state.matches.find((candidate) => candidate.hostId === state.currentUserId);
      if (!match) throw new Error("Missing hosted fixture");
      match.status = status;
      match.lockedAt = null;
      match.kickoffAt = new Date(state.now.getTime() + 4 * 60 * 60_000).toISOString();
      match.minPlayers = Math.max(match.counts.confirmed + 2, match.minPlayers);
      const api = createMockApi(state);

      expect((await api.getMatch(match.id)).viewer.canRemindSquad).toBe(false);
      await expectCode(api.remindSquad(match.id, { squadId: match.squad.id }), "rsvp_closed");
    },
  );

  it("rejects an explicit side the viewer does not control instead of retargeting", async () => {
    const state = createFixtureState();
    const match = state.matches.find((candidate) => candidate.hostId === state.currentUserId);
    if (!match) throw new Error("Missing hosted fixture");
    match.status = "filling";
    match.lockedAt = null;
    match.kickoffAt = new Date(state.now.getTime() + 4 * 60 * 60_000).toISOString();
    match.minPlayers = Math.max(match.counts.confirmed + 2, match.minPlayers);

    await expectCode(createMockApi(state).remindSquad(match.id, { squadId: "uncontrolled-side" }), "forbidden");
  });
});

describe("mock targeted player pings", () => {
  it("keeps an independent thirty-minute clock for each unanswered member", async () => {
    const state = createFixtureState();
    const match = state.matches.find((candidate) => candidate.hostId === state.currentUserId);
    if (!match) throw new Error("Missing hosted fixture");
    match.status = "filling";
    match.lockedAt = null;
    match.kickoffAt = new Date(state.now.getTime() + 4 * 60 * 60_000).toISOString();
    match.minPlayers = Math.max(match.counts.confirmed + 2, match.minPlayers);
    const target = state.players.find((player) =>
      player.id !== state.currentUserId &&
      state.squads.some((squad) => squad.id === match.squad.id && squad.memberIds.includes(player.id)) &&
      !match.players.some((entry) => entry.userId === player.id));
    if (!target) throw new Error("Missing unanswered squad member");
    const api = createMockApi(state);

    expect((await api.getMatch(match.id)).viewer.canPingSquadMember).toBe(true);
    const result = await api.pingSquadMember(match.id, { squadId: match.squad.id, userId: target.id });
    expect(new Date(result.nextAvailableAt).getTime()).toBe(state.now.getTime() + 30 * 60_000);
    await expectCode(api.pingSquadMember(match.id, { squadId: match.squad.id, userId: target.id }), "rate_limited");
    api.advanceTo(new Date(state.now.getTime() + 30 * 60_000));
    await expect(api.pingSquadMember(match.id, { squadId: match.squad.id, userId: target.id })).resolves.toEqual({
      nextAvailableAt: new Date(state.now.getTime() + 60 * 60_000).toISOString(),
    });
  });
});

describe("venue catalogue", () => {
  it("lists every seeded venue against the frozen schema", async () => {
    const venues = await createMockApi().listVenues();
    expect(venues.length).toBeGreaterThan(1);
    for (const venue of venues) {
      expect(venueSchema.safeParse(venue).success).toBe(true);
    }
  });

  // The defect this replaces: createMatch resolved the venue as state.matches[0].venue,
  // so exactly one venue was accepted and every other seeded venue threw "Unknown venue".
  // A create form offering three choices would have rejected two of them. Asserting only
  // the first venue would still pass against that bug, so every venue is exercised.
  it("accepts a match at any seeded venue, not just the first", async () => {
    const api = createMockApi();
    const venues = await api.listVenues();

    for (const venue of venues) {
      const match = await api.createMatch({
        venueId: venue.id,
        kickoffAt: "2026-09-01T20:00:00.000Z",
        durationMin: 90,
        minPlayers: 10,
        maxPlayers: 14,
        teamMode: "none",
        requiredRoles: ["ball"],
        notes: null,
      });
      expect(match.venue.id).toBe(venue.id);
      expect(match.status).toBe("filling");
      // The radii differ (120/120/220); carrying the wrong venue through would make
      // check-in validate against the wrong distance.
      expect(match.venue.checkinRadiusM).toBe(venue.checkinRadiusM);
      expect(match.players).toEqual(expect.arrayContaining([
        expect.objectContaining({ userId: match.hostId, rsvp: "in", isVerified: true }),
      ]));
      expect(match.viewer).toMatchObject({ isHost: true, rsvp: "in" });
    }
  });

  it("still rejects a venue that does not exist", async () => {
    await expectCode(
      createMockApi().createMatch({
        venueId: "30000000-0000-4000-8000-000000000999",
        kickoffAt: "2026-09-01T20:00:00.000Z",
        durationMin: 90,
        minPlayers: 10,
        maxPlayers: 14,
        teamMode: "none",
        requiredRoles: ["ball"],
        notes: null,
      }),
      "validation_failed",
    );
  });
});

describe("a match belongs to a squad", () => {
  const draft = (venueId: string) => ({
    venueId,
    kickoffAt: "2026-09-01T20:00:00.000Z",
    durationMin: 90,
    minPlayers: 10,
    maxPlayers: 14,
    teamMode: "none" as const,
    requiredRoles: ["ball" as const],
    notes: null,
  });

  it("accepts a UUID squad selection and rejects a malformed one at the contract boundary", () => {
    const venueId = "30000000-0000-4000-8000-000000000001";
    expect(createMatchInput.safeParse({
      ...draft(venueId), squadId: "60000000-0000-4000-8000-000000000002",
    }).success).toBe(true);
    expect(createMatchInput.safeParse({ ...draft(venueId), squadId: "not-a-squad" }).success)
      .toBe(false);
  });

  /**
   * The brief's Home is a combined feed across every squad the viewer belongs to, and it
   * requires each card to name its own squad. A match that does not carry one makes that
   * impossible, which is why `squad` is required on the summary rather than optional.
   */
  it("carries the squad the host called it in", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const [venue] = await api.listVenues();

    const match = await api.createMatch(draft(venue!.id));

    const hostSquad = seed.squads.find((squad) => squad.memberIds.includes(seed.currentUserId));
    expect(hostSquad).toBeDefined();
    // Read from the fixture rather than restated. CV-155 gave the demo squads crests and this
    // line said `crest: null`, so it failed for asserting the fixture's contents rather than the
    // behaviour it names — that a created match carries its host squad's identity, whatever it is.
    expect(match.squad).toEqual({
      id: hostSquad!.id, name: hostSquad!.name, timezone: hostSquad!.timezone, crest: hostSquad!.crest,
    });
  });

  /**
   * **Owner-reported twice: "the icon for the squad is still not on the big card".**
   *
   * A stored `MatchDetail` carries the squad ref it was created with, and the fixtures share one
   * frozen ref with `crest: null`. Setting a crest updated the squad and left every match card
   * showing initials — one squad rendering two identities on the same screen. The server does not
   * have this bug because its squad ref is a join recomputed on every read; this asserts the mock
   * re-derives it the same way, on both the detail and the summary the cards actually use.
   */
  it("shows a crest set after the match was made", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const squads = await api.listMySquads();
    const squad = squads[0];
    if (!squad) throw new Error("Missing squad fixture");
    const crest = { id: "lion", primary: "gold", secondary: "black" } as const;

    await api.renameSquad(squad.id, { name: squad.name, crest });

    const matches = await api.listMatches();
    const listed = matches.find((match) => match.squad.id === squad.id);
    expect(listed?.squad.crest).toEqual(crest);
    const detail = await api.getMatch(listed!.id);
    expect(detail.squad.crest).toEqual(crest);
  });

  it("uses the explicitly selected squad when the host belongs to more than one", async () => {
    const seed = createFixtureState();
    const secondSquad = {
      id: "60000000-0000-4000-8000-000000000002",
      name: "Monday 5v5s",
      handle: "monday-5v5s",
      crest: null,
      createdBy: seed.currentUserId,
      memberIds: [seed.currentUserId],
      archivedAt: null,
      timezone: TIMEZONE,
      visibility: "public" as const,
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    };
    seed.squads.push(secondSquad);
    const api = createMockApi(seed);
    const venues = await api.listVenues();
    const venue = venues[0];
    if (!venue) throw new Error("Missing venue fixture");

    const match = await api.createMatch({ ...draft(venue.id), squadId: secondSquad.id });

    expect(match.squad).toEqual({ id: secondSquad.id, name: secondSquad.name, timezone: secondSquad.timezone, crest: null });
  });

  it("refuses to guess between multiple joined squads", async () => {
    const seed = createFixtureState();
    seed.squads.push({
      id: "60000000-0000-4000-8000-000000000002",
      name: "Monday 5v5s",
      handle: "monday-5v5s",
      crest: null,
      createdBy: seed.currentUserId,
      memberIds: [seed.currentUserId],
      archivedAt: null,
      timezone: TIMEZONE,
      visibility: "public",
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    });
    const api = createMockApi(seed);
    const venues = await api.listVenues();
    const venue = venues[0];
    if (!venue) throw new Error("Missing venue fixture");

    await expectCode(api.createMatch(draft(venue.id)), "validation_failed");
  });

  it.each([
    ["unknown squad", "60000000-0000-4000-8000-000000000099", "squad_not_found"],
    ["archived squad", "60000000-0000-4000-8000-000000000002", "squad_archived"],
    ["another squad", "60000000-0000-4000-8000-000000000003", "not_a_squad_member"],
  ] as const)("refuses %s explicitly", async (_label, squadId, code) => {
    const seed = createFixtureState();
    seed.squads.push(
      {
        id: "60000000-0000-4000-8000-000000000002",
        name: "Old squad",
        handle: "old-squad",
        crest: null,
        createdBy: seed.currentUserId,
        memberIds: [seed.currentUserId],
        archivedAt: "2026-08-19T12:00:00.000Z",
        timezone: TIMEZONE,
        visibility: "public",
        visibilityChangedBy: null,
        visibilityChangedAt: null,
      },
      {
        id: "60000000-0000-4000-8000-000000000003",
        name: "Someone else's squad",
        handle: "someone-elses-squad",
        crest: null,
        createdBy: seed.players[1]?.id ?? "10000000-0000-4000-8000-000000000002",
        memberIds: [],
        archivedAt: null,
        timezone: TIMEZONE,
        visibility: "public",
        visibilityChangedBy: null,
        visibilityChangedAt: null,
      },
    );
    const api = createMockApi(seed);
    const venues = await api.listVenues();
    const venue = venues[0];
    if (!venue) throw new Error("Missing venue fixture");

    await expectCode(api.createMatch({ ...draft(venue.id), squadId }), code);
  });

  it("gives every fixture match a squad that the state actually contains", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);

    const matches = await api.listMatches();

    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) {
      // Not merely "has a squad": a match pointing at a squad this state does not hold is
      // the dangling reference two independent literals would produce, and no type catches
      // it because both halves are valid on their own.
      expect(seed.squads.map((squad) => squad.id)).toContain(match.squad.id);
    }
  });

  it("keeps the mock's squad visibility aligned with the real server", async () => {
    const seed = createFixtureState();
    const template = seed.matches[0];
    const other = seed.players[1];
    if (!template || !other) throw new Error("Missing fixture match or player");
    const foreignSquad = {
      id: "60000000-0000-4000-8000-000000000004",
      name: "Private Pickup",
      handle: "private-pickup",
      crest: null,
      createdBy: other.id,
      memberIds: [other.id],
      archivedAt: null,
      timezone: TIMEZONE,
      visibility: "public" as const,
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    };
    const foreignMatch = {
      ...template,
      id: "20000000-0000-4000-8000-000000000099",
      slug: "foreign-ball",
      squad: { id: foreignSquad.id, name: foreignSquad.name, timezone: TIMEZONE, crest: null },
      hostId: other.id,
      players: template.players.filter((player) => player.userId !== seed.currentUserId),
    };
    seed.squads.push(foreignSquad);
    seed.matches.push(foreignMatch);
    const api = createMockApi(seed);

    expect((await api.listMatches()).map((match) => match.id)).not.toContain(foreignMatch.id);
    await expectCode(api.getMatch(foreignMatch.id), "not_found");
    await expectCode(api.getMatchBySlug(foreignMatch.slug), "not_found");
    expect((await api.getPublicMatch(foreignMatch.slug)).slug).toBe(foreignMatch.slug);
  });

  /**
   * Refused rather than defaulted to the first squad.
   *
   * A match belongs to exactly one squad by the brief's invariant, and assigning one the
   * host is not in would write a row that contradicts it. `not_a_squad_member` is the
   * squad-action refusal; a *match read* by a non-member answers `not_found` instead, which
   * is the owner's 2026-08-16 split.
   */
  it("refuses a host who belongs to no squad", async () => {
    const seed = createFixtureState();
    seed.squads = seed.squads.map((squad) => ({
      ...squad,
      memberIds: squad.memberIds.filter((id) => id !== seed.currentUserId),
    }));
    const api = createMockApi(seed);
    const [venue] = await api.listVenues();

    await expectCode(api.createMatch(draft(venue!.id)), "not_a_squad_member");
  });
});

describe("host continuity", () => {
  it("defaults an omitted nominee to automatic selection", () => {
    expect(transferHostInput.parse({})).toEqual({ nomineeId: null });
    expect(transferHostInput.safeParse({ nomineeId: "not-a-user-id" }).success).toBe(false);
  });

  it("drops and passes to an explicit confirmed nominee in one operation", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    state.currentUserId = match.hostId;
    const nominee = match.players.find((player) =>
      player.userId !== null && player.userId !== match.hostId && player.isVerified && player.rsvp === "in");
    if (!nominee?.userId) throw new Error("Missing nominee fixture");
    const updated = await createMockApi(state).transferHost(match.id, { nomineeId: nominee.userId });
    expect(updated.hostId).toBe(nominee.userId);
    expect(updated.players.find((player) => player.userId === match.hostId)?.rsvp).toBe("out");
    expect(updated.viewer).toMatchObject({ isHost: false, rsvp: "out" });
  });

  it("auto-passes when a host uses the ordinary RSVP-out path", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    state.currentUserId = match.hostId;
    const updated = await createMockApi(state).setRsvp(match.id, { rsvp: "out" });
    expect(updated.hostId).not.toBe(match.hostId);
    expect(updated.viewer.isHost).toBe(false);
  });

  it("leaves the old host assigned when nobody else qualifies", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    state.currentUserId = match.hostId;
    for (const player of match.players) {
      if (player.userId !== match.hostId) player.rsvp = "out";
    }
    const updated = await createMockApi(state).transferHost(match.id, { nomineeId: null });
    expect(updated.hostId).toBe(match.hostId);
    expect(updated.viewer).toMatchObject({ isHost: true, rsvp: "out" });
  });
});

/**
 * **CV-139 — the mock's squad succession, which did not exist.**
 *
 * Owner-reported as "leaving a one member squad should delete the squad", from the preview. The
 * server has archived an emptied squad since CV-67 and `leave.database.test.ts` pins it; the mock
 * simply removed the member and left a zero-member squad listed in search with a Join button. The
 * defect was the divergence, not the server.
 */
describe("leaving a squad the mock owns", () => {
  function soloSquad() {
    const seed = createFixtureState();
    seed.squads.push({
      id: "60000000-0000-4000-8000-000000000009",
      name: "Solo FC",
      handle: "solo-fc",
      crest: null,
      createdBy: seed.currentUserId,
      memberIds: [seed.currentUserId],
      archivedAt: null,
      timezone: TIMEZONE,
      visibility: "public" as const,
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    });
    return seed;
  }
  const SOLO_ID = "60000000-0000-4000-8000-000000000009";

  /**
   * Asserted through the API rather than against the seed object. `createMockApi` copies the
   * seed, so a test holding the seed's squad watches an object nothing mutates — it would pass
   * or fail for reasons unrelated to the behaviour. Search and the squad list are also what a
   * person actually experiences here.
   */
  it("archives a squad whose last member leaves, and drops it from search", async () => {
    const api = createMockApi(soloSquad());
    expect(await api.searchSquads("Solo")).not.toEqual([]);

    await api.leaveSquad(SOLO_ID);

    expect(await api.searchSquads("Solo")).toEqual([]);
    expect(await api.listMySquads()).not.toContainEqual(
      expect.objectContaining({ id: SOLO_ID }),
    );
  });

  /** The mirror case: a squad somebody is still in must not be archived out from under them. */
  it("leaves a squad discoverable when somebody is still in it", async () => {
    const seed = soloSquad();
    const other = seed.players.find((player) => player.id !== seed.currentUserId);
    seed.squads.find((squad) => squad.id === SOLO_ID)!.memberIds.push(other!.id);
    const api = createMockApi(seed);

    await api.leaveSquad(SOLO_ID);

    const [found] = await api.searchSquads("Solo");
    expect(found).toMatchObject({ id: SOLO_ID, memberCount: 1 });
  });

  /**
   * **CV-139 review finding: the owner-succession half of the same fix had no test at all.**
   * Mutation-checked before writing this — reverting `squad.createdBy = successor` to a no-op
   * left all existing tests (this file's and the two above) passing, because neither one reads
   * `createdBy` again after the leave.
   *
   * `createMockApi` deep-clones its seed (`does not share state between mock instances`,
   * above), so there is no seam here for a genuine second viewpoint to check `isOwner` as the
   * successor would see it — reaching into the copied seed afterward is the exact trap the
   * comment above this describe block already names. `updateSquadMemberRole` is the nearest
   * thing the public API offers to an indirect read: it is refused unless the caller is
   * `squad.createdBy`, so the departed former owner succeeding at it would mean `createdBy`
   * never actually moved. Narrower than asserting the successor's id directly, but it is
   * provable through the API rather than around it.
   */
  it("moves owner-only authority off the departed creator once a successor takes over", async () => {
    const seed = soloSquad();
    const other = seed.players.find((player) => player.id !== seed.currentUserId);
    seed.squads.find((squad) => squad.id === SOLO_ID)!.memberIds.push(other!.id);
    const api = createMockApi(seed);

    await api.leaveSquad(SOLO_ID);

    // Still `state.currentUserId` for this instance — the departed creator. If `createdBy`
    // had not moved to `other`, this would still succeed instead of being refused.
    await expect(api.updateSquadMemberRole(SOLO_ID, other!.id, "manager"))
      .rejects.toMatchObject({ code: "forbidden" });
  });
});
