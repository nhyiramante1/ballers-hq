import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  matchPlayers,
  matches,
  profiles,
  ratings,
  squadMembers,
  squads,
  userBlocks,
  users,
  venues,
} from "@campus-ball/db";
import {
  createMockApi,
  createReviewFixtureState,
  type MockState,
} from "@campus-ball/shared/mock";
import type { MatchDetail } from "@campus-ball/shared";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { createMatchService } from "../match/service";
import { blockUser, listUserBlocks } from "../moderation/service";
import { createPlayerService } from "../player/service";
import { submitRating } from "../rating/service";
import { listMySquads, searchSquads } from "../squad/membership";
import { generateLineup, saveLineup } from "../lineup/service";

const NOW = new Date("2026-09-11T18:00:00.000Z");
const MISSING_PLAYER_ID = "90000000-0000-4000-8000-000000000001";

type ObservableError = { code: string | null; message: string };

/**
 * CV-192's first slice compares only the observable fields implicated by seven known drifts.
 * It is intentionally not a claim that every MatchApi operation, every response field, HTTP
 * authentication, or concurrency behaviour is in parity; those uncovered surfaces are named in
 * docs/product/CV_192_PARITY_PROBE.md. IDs are shared and clocks are fixed, so this probe does not
 * normalize either ordering or error codes away.
 */

function first<T>(values: readonly T[], label: string): T {
  const value = values[0];
  if (!value) throw new Error(`Parity fixture needs ${label}`);
  return value;
}

function completedMatch(state: MockState): MatchDetail {
  const match = state.matches.find((candidate) => candidate.status === "completed");
  if (!match) throw new Error("Parity fixture needs a completed match");
  return match;
}

function fillingMatch(state: MockState): MatchDetail {
  const match = state.matches.find((candidate) => candidate.status === "filling");
  if (!match) throw new Error("Parity fixture needs a filling match");
  return match;
}

async function captureError(run: () => Promise<unknown>): Promise<ObservableError> {
  try {
    await run();
  } catch (error) {
    const candidate = error as { code?: unknown; message?: unknown };
    return {
      code: typeof candidate.code === "string" ? candidate.code : null,
      message: typeof candidate.message === "string" ? candidate.message : String(error),
    };
  }
  throw new Error("Parity probe expected the operation to fail");
}

describe("mock/server parity probe for historically divergent operations", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());
  afterEach(() => vi.useRealTimers());

  async function seedServer(state: MockState, match: MatchDetail): Promise<void> {
    await harness.db.insert(users).values(state.players.map((player, index) => ({
      id: player.id,
      name: player.displayName,
      email: `parity-${index}@example.com`,
      emailVerified: false,
      image: player.avatarUrl,
    })));
    await harness.db.insert(accounts).values(state.players.map((player, index) => ({
      id: crypto.randomUUID(),
      userId: player.id,
      accountId: `parity-${index}`,
      providerId: "parity",
    })));
    await harness.db.insert(profiles).values(state.players.map((player) => ({
      userId: player.id,
      displayName: player.displayName,
      nickname: player.nickname,
      snapHandle: player.snapHandle,
      positions: player.positions,
      jerseyNo: player.jerseyNo,
      rating: player.rating ?? 80,
      matchNotificationsEnabled: player.matchNotificationsEnabled,
      onboardingVersion: player.onboardingVersion,
      visibility: player.visibility,
      ogBadgeRevealedAt: player.ogBadgeRevealedAt ? new Date(player.ogBadgeRevealedAt) : null,
    })));
    await harness.db.insert(squads).values(state.squads.map((squad) => ({
      id: squad.id,
      name: squad.name,
      normalizedHandle: squad.handle,
      crest: squad.crest?.id ?? null,
      crestPrimary: squad.crest?.primary ?? null,
      crestSecondary: squad.crest?.secondary ?? null,
      timezone: squad.timezone,
      visibility: squad.visibility,
      visibilityChangedBy: squad.visibilityChangedBy,
      visibilityChangedAt: squad.visibilityChangedAt ? new Date(squad.visibilityChangedAt) : null,
      createdBy: squad.createdBy,
      archivedAt: squad.archivedAt ? new Date(squad.archivedAt) : null,
      suspendedAt: squad.suspendedAt ? new Date(squad.suspendedAt) : null,
    })));
    await harness.db.insert(squadMembers).values(state.squads.flatMap((squad) =>
      squad.memberIds.map((userId) => ({
        squadId: squad.id,
        userId,
        role: squad.memberRoles?.[userId]
          ?? (squad.createdBy === userId ? "owner" as const : "member" as const),
      })),
    ));
    await harness.db.insert(venues).values({
      id: match.venue.id,
      name: match.venue.name,
      area: match.venue.area,
      lat: match.venue.lat,
      lng: match.venue.lng,
      checkinRadiusM: match.venue.checkinRadiusM,
    });
    await harness.db.insert(matches).values({
      id: match.id,
      slug: match.slug,
      squadId: match.squad.id,
      awaySquadId: match.awaySquad?.id ?? null,
      awaySquadAcceptedAt: match.opponentResponse?.status === "accepted"
        ? new Date(match.opponentResponse.respondedAt ?? NOW)
        : null,
      awaySquadDeclinedAt: match.opponentResponse?.status === "declined"
        ? new Date(match.opponentResponse.respondedAt ?? NOW)
        : null,
      hostId: match.hostId,
      venueId: match.venue.id,
      kickoffAt: new Date(match.kickoffAt),
      durationMin: match.durationMin,
      minPlayers: match.minPlayers,
      maxPlayers: match.maxPlayers,
      status: match.status,
      teamMode: match.teamMode,
      notes: match.notes,
      lockedAt: match.lockedAt ? new Date(match.lockedAt) : null,
      cancelledAt: match.status === "cancelled" ? NOW : null,
      ratingsRevealAt: new Date(NOW.getTime() + 60 * 60_000),
      ratingsRevealedAt: state.ratingsRevealedAt[match.id]
        ? new Date(state.ratingsRevealedAt[match.id])
        : null,
    });
    await harness.db.insert(matchPlayers).values(match.players.map((player) => ({
      id: player.id,
      matchId: match.id,
      squadId: player.squadId ?? null,
      userId: player.userId,
      guestName: player.userId === null ? player.displayName : null,
      rsvp: player.rsvp,
      rsvpAt: new Date(player.rsvpAt),
      source: player.source,
      isVerified: player.isVerified,
      checkedInAt: player.checkedInAt ? new Date(player.checkedInAt) : null,
      attendance: player.attendance,
    })));
    const matchRatings = state.ratings.filter((rating) => rating.matchId === match.id);
    if (matchRatings.length > 0) {
      await harness.db.insert(ratings).values(matchRatings.map((rating) => ({
        matchId: rating.matchId,
        raterId: rating.raterId,
        rateeId: rating.rateeId,
        overall: rating.overall,
      })));
    }
  }

  it("CV-143: a successful rating changes the viewer read on both implementations", async () => {
    const state = createReviewFixtureState(NOW);
    const match = completedMatch(state);
    delete state.ratingsRevealedAt[match.id];
    await seedServer(state, match);
    const mock = createMockApi(state);
    const target = first(match.players.filter((player) =>
      player.userId !== state.currentUserId && player.checkedInAt !== null), "rateable peer");
    const input = { stars: 4.5 } as const;

    const mockSubmission = await mock.ratePlayer(match.id, target.id, input);
    const serverSubmission = await submitRating(harness.db, {
      matchId: match.id,
      playerId: target.id,
      raterId: state.currentUserId,
      input,
      now: NOW,
    });
    const mockViewer = (await mock.getMatch(match.id)).viewer;
    const serverViewer = (await createMatchService(harness.db).get(match.id, state.currentUserId)).viewer;

    expect(mockSubmission).toEqual(serverSubmission);
    expect({
      hasRatedTeammates: mockViewer.hasRatedTeammates,
      ratingsGiven: mockViewer.ratingsGiven,
    }).toEqual({
      hasRatedTeammates: serverViewer.hasRatedTeammates,
      ratingsGiven: serverViewer.ratingsGiven,
    });
  });

  it("CV-147: display-name search agrees when the handle cannot satisfy the query", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const squad = first(state.squads.filter((candidate) =>
      !candidate.handle.includes(candidate.name.split(" ")[0]!.toLowerCase())), "name-only searchable squad");
    const query = first(squad.name.split(" "), "squad-name word");

    expect(await mock.searchSquads(query)).toEqual(await searchSquads(harness.db, query));
  });

  it("CV-154: reveal state follows the reveal timestamp rather than lifecycle spelling", async () => {
    const state = createReviewFixtureState(NOW);
    const match = completedMatch(state);
    await seedServer(state, match);
    const mock = createMockApi(state);

    expect((await mock.getMatch(match.id)).ratingReceived).toEqual(
      (await createMatchService(harness.db).get(match.id, state.currentUserId)).ratingReceived,
    );
  });

  it("CV-155: a match and its squad read expose the same crest on both implementations", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const mockSquad = first((await mock.listMySquads()).filter((squad) => squad.id === match.squad.id), "mock squad");
    const serverSquad = first((await listMySquads(harness.db, state.currentUserId))
      .filter((squad) => squad.id === match.squad.id), "server squad");
    const mockMatch = await mock.getMatch(match.id);
    const serverMatch = await createMatchService(harness.db).get(match.id, state.currentUserId);

    expect({ match: mockMatch.squad.crest, squad: mockSquad.crest }).toEqual({
      match: serverMatch.squad.crest,
      squad: serverSquad.crest,
    });
    expect(mockMatch.squad.crest).toEqual(mockSquad.crest);
  });

  it("CV-156: a viewer's own block does not remove the player or falsify the roster size", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const target = first(state.players.filter((player) => player.id !== state.currentUserId), "block target");

    await mock.blockUser(target.id);
    await blockUser(harness.db, {
      blockerId: state.currentUserId,
      blockedUserId: target.id,
      now: NOW,
    });
    const mockPlayers = await mock.listPlayers(match.squad.id);
    const serverPlayers = await createPlayerService(harness.db).list(
      match.squad.id,
      state.currentUserId,
    );

    expect({
      containsTarget: mockPlayers.some((player) => player.id === target.id),
      count: mockPlayers.length,
    }).toEqual({
      containsTarget: serverPlayers.some((player) => player.id === target.id),
      count: serverPlayers.length,
    });
  });

  it("CV-166: block management resolves the target's current display name", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const target = first(state.players.filter((player) => player.id !== state.currentUserId), "block target");
    const blockedAt = new Date(NOW.getTime() - 60_000);
    const oldDisplayName = target.displayName;
    target.displayName = "Renamed Player";
    await seedServer(state, match);
    await harness.db.insert(userBlocks).values({
      blockerId: state.currentUserId,
      blockedUserId: target.id,
      createdAt: blockedAt,
    });
    const mock = createMockApi(state, {
      userBlocks: [{ blockedUserId: target.id, displayName: oldDisplayName, createdAt: blockedAt.toISOString() }],
    });

    expect(await mock.listUserBlocks()).toEqual(await listUserBlocks(harness.db, state.currentUserId));
  });

  it("CV-189: the closed rating window wins over a missing target", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const input = { stars: 4 } as const;

    expect(await captureError(() => mock.ratePlayer(match.id, MISSING_PLAYER_ID, input))).toEqual(
      await captureError(() => submitRating(harness.db, {
        matchId: match.id,
        playerId: MISSING_PLAYER_ID,
        raterId: state.currentUserId,
        input,
        now: NOW,
      })),
    );
  });

  it("Slice 2: pending invitation capabilities and refusals agree at kickoff", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = state.squads[0];
    const away = state.squads[1];
    if (!home || !away) throw new Error("Parity fixture needs two squads");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.kickoffAt = NOW.toISOString();
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    expect((await mock.getMatch(match.id)).viewer.canConvertToInSquad).toBe(
      (await server.get(match.id, state.currentUserId)).viewer.canConvertToInSquad,
    );
    expect(await captureError(() => mock.convertSquadMatch(match.id, { teamMode: "none" }))).toEqual(
      await captureError(() => server.convertSquadMatch(
        match.id,
        { teamMode: "none" },
        state.currentUserId,
      )),
    );
  });

  it("Slice 2: an away-only controller sees the same closed response boundary", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = state.squads[0];
    const away = state.squads[1];
    const controller = state.players[2];
    if (!home || !away || !controller) throw new Error("Parity fixture needs two squads and a controller");
    home.memberIds = home.memberIds.filter((id) => id !== controller.id);
    if (!away.memberIds.includes(controller.id)) away.memberIds.push(controller.id);
    away.memberRoles = { ...away.memberRoles, [controller.id]: "manager" };
    state.currentUserId = controller.id;
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.kickoffAt = NOW.toISOString();
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    expect((await mock.getMatch(match.id)).viewer.canRespondForAwaySquad).toBe(
      (await server.get(match.id, controller.id)).viewer.canRespondForAwaySquad,
    );
    expect(await captureError(() => mock.acceptSquadMatch(match.id))).toEqual(
      await captureError(() => server.acceptSquadMatch(match.id, controller.id)),
    );
    expect(await captureError(() => mock.declineSquadMatch(match.id))).toEqual(
      await captureError(() => server.declineSquadMatch(match.id, controller.id)),
    );
  });

  it.each(["home", "away"] as const)("Slice 2: %s suspension refuses generation and save before stale-revision checks", async (side) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const away = state.squads.find((squad) => squad.id !== match.squad.id);
    if (!home || !away) throw new Error("Parity fixture needs both squads");
    state.currentUserId = match.hostId;
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: NOW.toISOString() };
    match.kickoffAt = new Date(NOW.getTime() + 3 * 60 * 60_000).toISOString();
    match.lockedAt = null;
    match.lineup = { ...match.lineup, revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false };
    match.players = match.players.filter((row) => row.userId !== null).slice(0, 4).map((row) => ({
      ...row, rsvp: "in" as const, isVerified: true, team: null, lineupSlot: null,
    }));
    await seedServer(state, match);
    const activeMock = createMockApi(state);
    const generated = await activeMock.generateLineup(match.id, { expectedRevision: 0 });
    expect(await generateLineup(harness.db, {
      matchId: match.id, hostId: state.currentUserId, input: { expectedRevision: 0 }, now: NOW,
    }, null)).toBe(generated.lineup.revision);
    const assignments = generated.players.flatMap((row) => row.team && row.lineupSlot
      ? [{ playerId: row.id, team: row.team, slot: row.lineupSlot }] : []);
    const validInput = { expectedRevision: generated.lineup.revision, assignments };
    const saved = await activeMock.saveLineup(match.id, validInput);
    expect(await saveLineup(harness.db, {
      matchId: match.id, hostId: state.currentUserId, input: validInput, now: NOW,
    }, null)).toBe(saved.lineup.revision);
    Object.assign(match, saved);
    const suspended = side === "home" ? home : away;
    suspended.suspendedAt = NOW.toISOString();
    await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, suspended.id));
    const beforeRows = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    const [beforeMatch] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    const mock = createMockApi(state);
    const closedGeneration = { expectedRevision: 999 };
    const closedSave = { expectedRevision: 999, assignments: [] };
    for (const [mockRun, serverRun] of [
      [
        () => mock.generateLineup(match.id, closedGeneration),
        () => generateLineup(harness.db, { matchId: match.id, hostId: state.currentUserId, input: closedGeneration, now: NOW }, null),
      ],
      [
        () => mock.saveLineup(match.id, closedSave),
        () => saveLineup(harness.db, { matchId: match.id, hostId: state.currentUserId, input: closedSave, now: NOW }, null),
      ],
    ] as const) {
      const mockError = await captureError(mockRun);
      const serverError = await captureError(serverRun);
      expect(mockError).toEqual({ code: "not_found", message: "Match not found" });
      expect(serverError).toEqual(mockError);
    }
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(beforeRows);
    expect((await harness.db.select().from(matches).where(eq(matches.id, match.id)))[0]).toEqual(beforeMatch);
  });

  it("Slice 2: suspended-away acceptance and decline refuse before modifying the pending invitation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const away = state.squads.find((squad) => squad.id !== match.squad.id);
    const controller = state.players[2];
    if (!home || !away || !controller) throw new Error("Parity fixture needs an away controller");
    home.memberIds = home.memberIds.filter((id) => id !== controller.id);
    if (!away.memberIds.includes(controller.id)) away.memberIds.push(controller.id);
    away.memberRoles = { ...away.memberRoles, [controller.id]: "manager" };
    state.currentUserId = controller.id;
    away.suspendedAt = NOW.toISOString();
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.kickoffAt = new Date(NOW.getTime() + 3 * 60 * 60_000).toISOString();
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    for (const [mockRun, serverRun] of [
      [() => mock.acceptSquadMatch(match.id), () => server.acceptSquadMatch(match.id, controller.id)],
      [() => mock.declineSquadMatch(match.id), () => server.declineSquadMatch(match.id, controller.id)],
    ] as const) {
      const mockError = await captureError(mockRun);
      const serverError = await captureError(serverRun);
      expect(mockError).toEqual({ code: "not_found", message: "Match not found" });
      expect(serverError).toEqual(mockError);
    }
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(stored).toMatchObject({ awaySquadAcceptedAt: null, awaySquadDeclinedAt: null });
  });

  it("Slice 2: a suspended opponent degrades the list row but closes direct access", async () => {
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const away = state.squads[1];
    if (!away) throw new Error("Parity fixture needs an away squad");
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "pending", respondedAt: null };
    away.suspendedAt = NOW.toISOString();
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    const mockSummary = (await mock.listMatches()).find((candidate) => candidate.id === match.id);
    const serverSummary = (await server.list(state.currentUserId)).find((candidate) => candidate.id === match.id);
    expect({ awaySquad: mockSummary?.awaySquad, response: mockSummary?.opponentResponse }).toEqual({
      awaySquad: serverSummary?.awaySquad,
      response: serverSummary?.opponentResponse,
    });
    expect(mockSummary?.awaySquad).toBeNull();
    expect(await captureError(() => mock.getMatch(match.id))).toEqual(
      await captureError(() => server.get(match.id, state.currentUserId)),
    );
  });
});
