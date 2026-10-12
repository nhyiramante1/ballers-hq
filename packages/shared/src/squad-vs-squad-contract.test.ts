import { describe, expect, it } from "vitest";

import {
  addPlayerInput,
  cancelMatchInput,
  convertSquadMatchInput,
  createSquadMatchInput,
  guestTapInInput,
  matchDetailSchema,
  matchSummarySchema,
  publicMatchSchema,
  reportMatchResultInput,
  reviseMatchResultInput,
  rsvpInput,
  routes,
} from "./contract";
import { TEAM_MODE } from "./types";
import { createMockApi, createReviewFixtureState } from "./mock";

const HOME_ID = "60000000-0000-4000-8000-000000000001";
const AWAY_ID = "60000000-0000-4000-8000-000000000002";

describe("squad-vs-squad additive contract", () => {
  it("defaults every new response field for an older ordinary-match payload", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const legacyDetail = state.matches[0];
    if (!legacyDetail) throw new Error("Missing fixture match");

    const parsedDetail = matchDetailSchema.parse(legacyDetail);
    expect(parsedDetail).toMatchObject({
      organizerName: null,
      organizerSquadContacts: null,
      organizerCheckInCounts: null,
      organizerTeamSheets: null,
      organizerTrail: null,
      awaySquad: null,
      opponentResponse: null,
      viewer: {
        canManageMatch: false,
        canManageGuests: false,
        canRespondForAwaySquad: false,
        canConvertToInSquad: false,
        canReportResult: false,
        canCorrectResult: false,
        canDisputeResult: false,
        canWithdrawResultDispute: false,
      },
      result: null,
    });
    expect(parsedDetail.players.every((player) => player.squadId === null)).toBe(true);

    const publicPayload = await createMockApi(state).getPublicMatch(legacyDetail.slug);
    const { guestSquadChoices: _omitted, result: _result, ...legacyPublic } = publicPayload;
    expect(publicMatchSchema.parse(legacyPublic)).toMatchObject({ guestSquadChoices: [], result: null });
  });

  it("carries an accepted opponent and immutable roster sides without changing team mode", () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const detail = state.matches[0];
    const away = state.squads.find((squad) => squad.id === AWAY_ID);
    if (!detail || !away) throw new Error("Missing squad fixture");
    detail.awaySquad = {
      id: away.id,
      name: away.name,
      timezone: away.timezone,
      crest: away.crest,
    };
    detail.opponentResponse = {
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    };
    detail.players = detail.players.map((player) => ({ ...player, squadId: HOME_ID }));

    const parsed = matchDetailSchema.parse(detail);
    expect(parsed.awaySquad?.id).toBe(AWAY_ID);
    expect(parsed.opponentResponse).toEqual({
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    });
    expect(parsed.players.every((player) => player.squadId === HOME_ID)).toBe(true);
    expect(parsed.teamMode).toBe("none");
    expect(TEAM_MODE).not.toContain("squads");
  });

  it("keeps build-18 request bodies valid and admits only UUID side extensions", () => {
    expect(rsvpInput.parse({ rsvp: "in" })).toEqual({ rsvp: "in" });
    expect(addPlayerInput.parse({ name: "Legacy guest" })).toEqual({ name: "Legacy guest" });
    expect(guestTapInInput.parse({ name: "Public guest" })).toEqual({ name: "Public guest" });

    expect(rsvpInput.parse({ rsvp: "in", squadId: HOME_ID }).squadId).toBe(HOME_ID);
    expect(addPlayerInput.parse({ name: "Away guest", squadId: AWAY_ID }).squadId).toBe(AWAY_ID);
    expect(guestTapInInput.parse({ name: "Away guest", squadId: AWAY_ID }).squadId).toBe(AWAY_ID);
    for (const schema of [rsvpInput, addPlayerInput, guestTapInInput]) {
      const base = schema === rsvpInput
        ? { rsvp: "in", squadId: "home" }
        : { name: "Guest name", squadId: "home" };
      expect(schema.safeParse(base).success).toBe(false);
    }
  });

  it("accepts a named or number-only host-added player and bounds jersey numbers", () => {
    expect(addPlayerInput.parse({ name: "  Named guest  " })).toEqual({ name: "Named guest" });
    expect(addPlayerInput.parse({ jerseyNo: 27, preferredPosition: "fwd" })).toEqual({
      jerseyNo: 27,
      preferredPosition: "fwd",
    });
    expect(addPlayerInput.parse({ name: "  ", jerseyNo: 8 })).toEqual({ jerseyNo: 8 });
    expect(addPlayerInput.safeParse({}).success).toBe(false);
    expect(addPlayerInput.safeParse({ preferredPosition: "mid" }).success).toBe(false);
    expect(addPlayerInput.safeParse({ jerseyNo: 0 }).success).toBe(false);
    expect(addPlayerInput.safeParse({ jerseyNo: 100 }).success).toBe(false);
  });

  it("requires both sides on the dedicated create shape while leaving ordinary create separate", () => {
    const base = {
      venueId: "30000000-0000-4000-8000-000000000001",
      kickoffAt: "2026-10-01T20:00:00.000Z",
      homeMinPlayers: 10,
    };
    expect(createSquadMatchInput.safeParse({
      ...base,
      homeSquadId: HOME_ID,
      awaySquadId: AWAY_ID,
    }).success).toBe(true);
    expect(createSquadMatchInput.safeParse({ ...base, homeSquadId: HOME_ID }).success).toBe(false);
    expect(createSquadMatchInput.safeParse({
      ...base,
      homeSquadId: HOME_ID,
      awaySquadId: "not-a-squad",
    }).success).toBe(false);
  });

  it("addresses every invitation operation through a dedicated additive route", () => {
    expect(routes.squadMatches).toBe("/api/matches/squad");
    expect(routes.acceptSquadMatch(HOME_ID)).toBe(`/api/matches/${HOME_ID}/opponent/accept`);
    expect(routes.declineSquadMatch(HOME_ID)).toBe(`/api/matches/${HOME_ID}/opponent/decline`);
    expect(routes.convertSquadMatch(HOME_ID)).toBe(`/api/matches/${HOME_ID}/opponent/convert`);
    expect(routes.squadOpponents(HOME_ID, "East & West")).toBe(
      `/api/squads/${HOME_ID}/opponents?q=East%20%26%20West`,
    );
    expect(routes.squadOpponentSuggestions(HOME_ID)).toBe(
      `/api/squads/${HOME_ID}/opponents/suggestions`,
    );
    expect(convertSquadMatchInput.safeParse({ teamMode: "auto" }).success).toBe(true);
    expect(convertSquadMatchInput.safeParse({ teamMode: "squads" }).success).toBe(false);
    expect(cancelMatchInput.parse({})).toEqual({});
    expect(cancelMatchInput.parse({ actingSquadId: AWAY_ID })).toEqual({ actingSquadId: AWAY_ID });
    expect(cancelMatchInput.safeParse({ actingSquadId: "away" }).success).toBe(false);
  });

  it("adds dedicated revisioned result routes with discriminated outcome-or-score input", () => {
    expect(routes.reportMatchResult(HOME_ID)).toBe(`/api/matches/${HOME_ID}/result`);
    expect(routes.disputeMatchResult(HOME_ID)).toBe(`/api/matches/${HOME_ID}/result/dispute`);
    expect(routes.withdrawMatchResultDispute(HOME_ID))
      .toBe(`/api/matches/${HOME_ID}/result/dispute/withdraw`);
    expect(reportMatchResultInput.parse({ kind: "outcome", expectedRevision: 0, outcome: "draw" }))
      .toEqual({ kind: "outcome", expectedRevision: 0, outcome: "draw" });
    expect(reportMatchResultInput.parse({ kind: "score", expectedRevision: 0, homeScore: 0, awayScore: 99 }))
      .toEqual({ kind: "score", expectedRevision: 0, homeScore: 0, awayScore: 99 });
    expect(reportMatchResultInput.parse({ kind: "forfeit", expectedRevision: 0, forfeitedSide: "both" }))
      .toEqual({ kind: "forfeit", expectedRevision: 0, forfeitedSide: "both" });
    expect(reportMatchResultInput.safeParse({ kind: "score", expectedRevision: 0, homeScore: 2 }).success).toBe(false);
    expect(reportMatchResultInput.safeParse({ kind: "outcome", expectedRevision: 0, outcome: "win" }).success).toBe(false);
    expect(reviseMatchResultInput.parse({ expectedRevision: 2 })).toEqual({ expectedRevision: 2 });
    expect(reviseMatchResultInput.safeParse({ expectedRevision: -1 }).success).toBe(false);
  });

  it("creates and searches the same pending challenge in the mock implementation", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const home = state.squads[0];
    const away = state.squads[1];
    const template = state.matches[0];
    if (!home || !away || !template) throw new Error("Missing review fixture");
    const api = createMockApi(state);
    const discovered = await api.searchSquadOpponents(home.id, "eastside");
    expect(discovered.map((squad) => squad.id)).toEqual([away.id]);

    const created = await api.createSquadMatch({
      homeSquadId: home.id,
      awaySquadId: away.id,
      venueId: template.venue.id,
      kickoffAt: template.kickoffAt,
      durationMin: 90,
      homeMinPlayers: 2,
      maxPlayers: 12,
      teamMode: "auto",
      requiredRoles: [],
      notes: null,
    });
    expect(created).toMatchObject({
      squad: { id: home.id },
      organizerName: null,
      organizerSquadContacts: null,
      organizerCheckInCounts: null,
      organizerTrail: null,
      awaySquad: { id: away.id },
      opponentResponse: { status: "pending", respondedAt: null },
      teamMode: "none",
      viewer: { canManageMatch: true, canManageGuests: true, canConvertToInSquad: true },
    });
    expect(created.players[0]?.squadId).toBe(home.id);
  });

  it("creates a neutral organiser draft without turning the organiser into a player in the mock", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const home = state.squads[0];
    const away = state.squads[1];
    const template = state.matches[0];
    const sourcePlayer = state.players[0];
    if (!home || !away || !template || !sourcePlayer) throw new Error("Missing review fixture");
    const organizer = {
      ...sourcePlayer,
      id: "70000000-0000-4000-8000-000000000099",
      displayName: "Neutral Organizer",
      nickname: "Whistle",
    };
    state.players.push(organizer);
    state.currentUserId = organizer.id;
    const api = createMockApi(state);

    const created = await api.createSquadMatch({
      asOrganizer: true,
      homeSquadId: home.id,
      awaySquadId: away.id,
      venueId: template.venue.id,
      kickoffAt: template.kickoffAt,
      durationMin: 90,
      maxPlayers: 12,
      teamMode: "auto",
      requiredRoles: [],
      notes: null,
    });

    expect(created).toMatchObject({
      status: "draft",
      organizerId: organizer.id,
      organizerName: "Whistle",
      organizerSquadContacts: {
        home: { displayName: expect.any(String) },
        away: { displayName: expect.any(String) },
      },
      organizerCheckInCounts: { home: 0, away: 0 },
      organizerTrail: [],
      homeSquadResponse: { status: "pending" },
      opponentResponse: { status: "pending" },
      viewer: { isOrganizer: true, canManageMatch: true, canEditLineup: false, rsvp: null },
    });
    expect(created.players).toEqual([]);
    await expect(api.setRsvp(created.id, { rsvp: "in" })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("keeps mock fixture-officer contacts and side counts exclusive to the organiser", async () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const arranged = state.matches.find((match) => match.organizerId != null);
    const template = state.matches.find((match) => match.players.length >= 3);
    const home = arranged && state.squads.find((squad) => squad.id === arranged.squad.id);
    const away = arranged?.awaySquad && state.squads.find((squad) => squad.id === arranged.awaySquad?.id);
    const players = template?.players.slice(0, 3);
    if (!arranged?.organizerId || !home || !away || !players || players.length < 3) {
      throw new Error("Missing organiser fixture evidence");
    }
    arranged.status = "filling";
    arranged.homeSquadResponse = { status: "accepted", respondedAt: arranged.kickoffAt };
    arranged.opponentResponse = { status: "accepted", respondedAt: arranged.kickoffAt };
    arranged.squadMatchSettings = {
      homeMinPlayers: 2,
      awayMinPlayers: 2,
      homeConfirmed: 2,
      awayConfirmed: 1,
      homeSharesLineup: true,
      awaySharesLineup: false,
      revision: 1,
    };
    arranged.players = [
      { ...players[0]!, id: "70000000-0000-4000-8000-000000000101", userId: home.memberIds[0]!, squadId: home.id,
        checkedInAt: arranged.kickoffAt, team: "a", lineupSlot: { position: "def", ordinal: 1 } },
      { ...players[1]!, id: "70000000-0000-4000-8000-000000000102", userId: home.memberIds[1]!, squadId: home.id,
        checkedInAt: arranged.kickoffAt, team: "a", lineupSlot: { position: "fwd", ordinal: 1 } },
      { ...players[2]!, id: "70000000-0000-4000-8000-000000000103", userId: away.memberIds[0]!, squadId: away.id,
        checkedInAt: arranged.kickoffAt, team: "b", lineupSlot: { position: "gk", ordinal: 1 } },
    ];

    state.currentUserId = arranged.organizerId;
    const organizerView = await createMockApi(state).getMatch(arranged.id);
    expect(organizerView).toMatchObject({
      organizerSquadContacts: {
        home: { displayName: expect.any(String) },
        away: { displayName: expect.any(String) },
      },
      organizerCheckInCounts: { home: 2, away: 1 },
    });
    expect(organizerView.players).toEqual([]);
    expect(organizerView.organizerTeamSheets).toEqual({
      home: arranged.players.slice(0, 2).map((player) => ({
        displayName: state.players.find((profile) => profile.id === player.userId)?.displayName ?? player.displayName,
        jerseyNo: state.players.find((profile) => profile.id === player.userId)?.jerseyNo ?? null,
        team: player.team,
        lineupSlot: player.lineupSlot,
      })).sort((left, right) => left.displayName.localeCompare(right.displayName)),
      away: null,
    });

    arranged.squadMatchSettings.homeSharesLineup = false;
    arranged.squadMatchSettings.awaySharesLineup = true;
    const mirroredOrganizerView = await createMockApi(state).getMatch(arranged.id);
    expect(mirroredOrganizerView.players).toEqual([]);
    expect(mirroredOrganizerView.organizerTeamSheets).toEqual({
      home: null,
      away: arranged.players.slice(2).map((player) => ({
        displayName: state.players.find((profile) => profile.id === player.userId)?.displayName ?? player.displayName,
        jerseyNo: state.players.find((profile) => profile.id === player.userId)?.jerseyNo ?? null,
        team: player.team,
        lineupSlot: player.lineupSlot,
      })).sort((left, right) => left.displayName.localeCompare(right.displayName)),
    });

    const ordinaryMember = home.memberIds.find((id) => id !== home.createdBy);
    if (!ordinaryMember) throw new Error("Missing ordinary home member");
    for (const viewerId of [home.createdBy, away.createdBy, ordinaryMember]) {
      state.currentUserId = viewerId;
      expect(await createMockApi(state).getMatch(arranged.id)).toMatchObject({
        organizerSquadContacts: null,
        organizerCheckInCounts: null,
        organizerTeamSheets: null,
      });
    }
  });

  it("projects only the bounded mock trail to the organiser", async () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const arranged = state.matches.find((match) => match.organizerId != null);
    const home = arranged && state.squads.find((squad) => squad.id === arranged.squad.id);
    const away = arranged?.awaySquad && state.squads.find((squad) => squad.id === arranged.awaySquad?.id);
    if (!arranged?.organizerId || !home || !away) throw new Error("Missing organiser trail fixture");
    const homeContact = state.players.find((player) => player.id === home.createdBy);
    const awayContact = state.players.find((player) => player.id === away.createdBy);
    if (!homeContact || !awayContact) throw new Error("Missing squad contacts");
    arranged.status = "filling";
    arranged.homeSquadResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    arranged.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    const start = "2028-01-09T01:00:00.000Z";
    state.organizerTrailEvents = [
      { matchId: arranged.id, kind: "match.opponent_declined", userId: awayContact.id,
        payload: { squadId: away.id }, createdAt: "2028-01-09T01:00:01.000Z" },
      // Deliberately inserted second: the mock must preserve production's chronological projection.
      { matchId: arranged.id, kind: "match.opponent_accepted", userId: home.memberIds[1] ?? null,
        payload: { squadId: home.id }, createdAt: start },
      { matchId: arranged.id, kind: "match.result_reported", userId: arranged.organizerId,
        payload: { representedSide: "organizer" }, createdAt: "2028-01-09T01:00:02.000Z" },
      { matchId: arranged.id, kind: "match.result_disputed", userId: homeContact.id,
        payload: { representedSide: "home" }, createdAt: "2028-01-09T01:00:03.000Z" },
      { matchId: arranged.id, kind: "match.kickoff_changed", userId: arranged.organizerId,
        payload: null, createdAt: "2028-01-09T01:00:04.000Z" },
      { matchId: arranged.id, kind: "rsvp.in", userId: home.memberIds[1] ?? null,
        payload: { displayName: "Must not leak" }, createdAt: "2028-01-09T01:00:05.000Z" },
      { matchId: arranged.id, kind: "lineup.updated", userId: homeContact.id,
        payload: null, createdAt: "2028-01-09T01:00:06.000Z" },
    ];

    state.currentUserId = arranged.organizerId;
    expect((await createMockApi(state).getMatch(arranged.id)).organizerTrail).toEqual([
      { kind: "squad_accepted", occurredAt: start, actorName: null, squadName: home.name },
      { kind: "squad_declined", occurredAt: "2028-01-09T01:00:01.000Z",
        actorName: expect.any(String), squadName: away.name },
      { kind: "result_reported", occurredAt: "2028-01-09T01:00:02.000Z",
        actorName: expect.any(String), squadName: null },
      { kind: "result_disputed", occurredAt: "2028-01-09T01:00:03.000Z",
        actorName: expect.any(String), squadName: home.name },
      { kind: "kickoff_changed", occurredAt: "2028-01-09T01:00:04.000Z",
        actorName: expect.any(String), squadName: null },
    ]);

    const ordinaryMember = home.memberIds.find((id) => id !== home.createdBy);
    if (!ordinaryMember) throw new Error("Missing ordinary member");
    for (const viewerId of [home.createdBy, away.createdBy, ordinaryMember]) {
      state.currentUserId = viewerId;
      await expect(createMockApi(state).getMatch(arranged.id)).resolves.toMatchObject({ organizerTrail: null });
    }
  });

  it("appends an organiser's mock result report to the same trail read", async () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const arranged = state.matches.find((match) => match.organizerId != null);
    if (!arranged?.organizerId) throw new Error("Missing organiser result fixture");
    arranged.status = "completed";
    arranged.kickoffAt = "2028-01-09T02:00:00.000Z";
    arranged.homeSquadResponse = { status: "accepted", respondedAt: "2028-01-08T12:00:00.000Z" };
    arranged.opponentResponse = { status: "accepted", respondedAt: "2028-01-08T12:00:00.000Z" };
    arranged.result = null;
    state.currentUserId = arranged.organizerId;
    state.organizerTrailEvents = [];
    const api = createMockApi(state);

    await api.reportMatchResult(arranged.id, {
      kind: "outcome",
      expectedRevision: 0,
      outcome: "draw",
    });
    expect((await api.getMatch(arranged.id)).organizerTrail).toEqual([{
      kind: "result_reported",
      occurredAt: state.now.toISOString(),
      actorName: expect.any(String),
      squadName: null,
    }]);
  });

  it("rejects unusable mock opponents without creating the wrong ordinary match", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const home = state.squads[0];
    const away = state.squads[1];
    const template = state.matches[0];
    if (!home || !away || !template) throw new Error("Missing review fixture");
    away.visibility = "private";
    const api = createMockApi(state);
    await expect(api.createSquadMatch({
      homeSquadId: home.id,
      awaySquadId: away.id,
      venueId: template.venue.id,
      kickoffAt: template.kickoffAt,
      durationMin: 90,
      homeMinPlayers: 2,
      maxPlayers: null,
      teamMode: "none",
      requiredRoles: [],
      notes: null,
    })).rejects.toMatchObject({ code: "squad_not_found" });
  });

  it("accepts through the away controller and observes the per-side lock floor in the mock", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    const awayOwner = state.players[1];
    if (!match || !away || !awayOwner) throw new Error("Missing review fixture");
    state.currentUserId = awayOwner.id;
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.minPlayers = 2;
    match.roles = [];
    match.players = match.players.slice(0, 2).map((player) => ({
      ...player,
      squadId: match.squad.id,
    }));

    const accepted = await createMockApi(state).acceptSquadMatch(match.id);
    expect(accepted.opponentResponse?.status).toBe("accepted");
    expect(accepted.status).toBe("filling");
    expect(accepted.lockedAt).toBeNull();
  });

  it("converts a pending mock challenge without leaving away identity behind", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    if (!match || !away) throw new Error("Missing review fixture");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.players = match.players.map((player, index) => ({
      ...player,
      squadId: index === 0 ? match.squad.id : away.id,
    }));

    const converted = await createMockApi(state).convertSquadMatch(match.id, { teamMode: "auto" });
    expect(converted).toMatchObject({ awaySquad: null, opponentResponse: null, teamMode: "auto" });
    expect(converted.players).toHaveLength(1);
    expect(converted.players[0]?.squadId).toBeNull();
  });

  it("keeps mock summaries and public choices aligned with pending and accepted state", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const detail = state.matches[0];
    const away = state.squads.find((squad) => squad.id === AWAY_ID);
    if (!detail || !away) throw new Error("Missing squad fixture");
    detail.awaySquad = {
      id: away.id,
      name: away.name,
      timezone: away.timezone,
      crest: away.crest,
    };
    detail.opponentResponse = { status: "pending", respondedAt: null };
    const api = createMockApi(state);

    const pendingSummary = (await api.listMatches()).find((match) => match.id === detail.id);
    expect(matchSummarySchema.parse(pendingSummary)).toMatchObject({
      awaySquad: { id: AWAY_ID },
      opponentResponse: { status: "pending", respondedAt: null },
    });
    expect((await api.getPublicMatch(detail.slug)).guestSquadChoices).toEqual([
      { id: detail.squad.id, name: detail.squad.name },
    ]);

    state.matches[0]!.opponentResponse = {
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    };
    const acceptedApi = createMockApi(state);
    expect((await acceptedApi.getPublicMatch(detail.slug)).guestSquadChoices).toEqual([
      { id: detail.squad.id, name: detail.squad.name },
      { id: away.id, name: away.name },
    ]);
  });

  it("keeps accepted public guest and controller-add ingress on explicit persisted sides", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    const awayOwner = state.players.find((player) => away?.createdBy === player.id);
    if (!match || !away || !awayOwner) throw new Error("Missing squad fixture");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    match.players = match.players.map((player) => ({ ...player, squadId: match.squad.id }));

    await expect(createMockApi(state).tapInAsGuest(match.slug, { name: "Ambiguous Guest" }))
      .rejects.toMatchObject({ code: "validation_failed" });
    const withGuest = await createMockApi(state).tapInAsGuest(match.slug, {
      name: "Away Guest",
      squadId: away.id,
    });
    expect(withGuest.players.some((player) => player.displayName === "Away Guest")).toBe(true);

    state.currentUserId = awayOwner.id;
    const added = await createMockApi(state).addPlayer(match.id, {
      name: "Away Friend",
      squadId: away.id,
    });
    expect(added.players.find((player) => player.displayName === "Away Friend")?.squadId)
      .toBe(away.id);
  });

  it("generates and validates the mock lineup against persisted squad sides", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    if (!match || !away) throw new Error("Missing squad fixture");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    match.players = match.players.slice(0, 5).map((player, index) => ({
      ...player,
      rsvp: "in" as const,
      isVerified: true,
      squadId: index < 3 ? match.squad.id : away.id,
    }));

    const api = createMockApi(state);
    const generated = await api.generateLineup(match.id, {
      expectedRevision: match.lineup.revision,
    });
    expect(generated.players.filter((player) => player.team === "a")).toHaveLength(3);
    expect(generated.players.filter((player) => player.team === "b")).toHaveLength(2);
    const crossed = generated.players.flatMap((player) => player.lineupSlot && player.team
      ? [{
          playerId: player.id,
          team: player.id === generated.players[0]?.id
            ? (player.team === "a" ? "b" as const : "a" as const)
            : player.team,
          slot: player.lineupSlot,
        }]
      : []);
    await expect(api.saveLineup(match.id, {
      expectedRevision: generated.lineup.revision,
      assignments: crossed,
    }))
      .rejects.toMatchObject({ code: "lineup_conflict" });
  });

  it("keeps a suspended-away match in the mock list but refuses its direct reads and writes", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    if (!match || !away) throw new Error("Missing squad fixture");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    away.suspendedAt = state.now.toISOString();
    const api = createMockApi(state);

    const summary = (await api.listMatches()).find((candidate) => candidate.id === match.id);
    expect(summary).toMatchObject({ id: match.id, awaySquad: null, opponentResponse: { status: "pending" } });
    await expect(api.getMatch(match.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(api.convertSquadMatch(match.id, { teamMode: "none" }))
      .rejects.toMatchObject({ code: "not_found" });
  });

  it("closes mock invitation capabilities and writes at kickoff", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    const awayOnlyController = state.players[2];
    if (!match || !away || !awayOnlyController) throw new Error("Missing squad fixture");
    state.squads[0]!.memberIds = state.squads[0]!.memberIds
      .filter((id) => id !== awayOnlyController.id);
    if (!away.memberIds.includes(awayOnlyController.id)) away.memberIds.push(awayOnlyController.id);
    away.memberRoles = { ...away.memberRoles, [awayOnlyController.id]: "manager" };
    state.currentUserId = awayOnlyController.id;
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.kickoffAt = state.now.toISOString();
    const api = createMockApi(state);

    expect((await api.getMatch(match.id)).viewer.canRespondForAwaySquad).toBe(false);
    await expect(api.acceptSquadMatch(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });
    await expect(api.declineSquadMatch(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });

    match.opponentResponse = { status: "declined", respondedAt: state.now.toISOString() };
    const homeState = { ...state, currentUserId: match.hostId };
    const homeApi = createMockApi(homeState);
    expect((await homeApi.getMatch(match.id)).viewer.canConvertToInSquad).toBe(false);
    await expect(homeApi.convertSquadMatch(match.id, { teamMode: "none" }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it("requires a dual controller to identify the withdrawing squad", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const match = state.matches[0];
    const away = state.squads[1];
    if (!match || !away) throw new Error("Missing squad fixture");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    away.memberRoles = { ...away.memberRoles, [state.currentUserId]: "manager" };
    const api = createMockApi(state);

    await expect(api.cancelMatch(match.id)).rejects.toMatchObject({ code: "validation_failed" });
    await expect(api.cancelMatch(match.id, { actingSquadId: away.id }))
      .resolves.toMatchObject({ status: "cancelled" });
  });
});
