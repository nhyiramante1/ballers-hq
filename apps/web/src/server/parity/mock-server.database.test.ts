import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  events,
  matchPlayers,
  matchRoles,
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
import { matchSummarySchema } from "@campus-ball/shared/contract";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

import { createMatchService } from "../match/service";
import { blockUser, listUserBlocks } from "../moderation/service";
import { createPlayerService } from "../player/service";
import { ratingStarsToEngineScore } from '@campus-ball/shared/rating';
import { revealRatings, submitRating } from "../rating/service";
import { listMySquads, searchSquads } from "../squad/membership";
import { setRsvp, dropHostAndTransfer } from "../match/rsvp";
import { addPlayer } from "../match/add-player";
import { removePlayer } from "../match/remove-player";
import { checkIn } from "../match/check-in";
import { vouchAttendance } from "../match/attendance";
import { tapInAsGuest, getPublicMatch, approveGuest, rejectGuest } from "../match/guest";
import { generateLineup, generateSideLineup, saveLineup } from "../lineup/service";
import { updateAccountLineupView, updateMatchLineupView } from "../lineup/preferences";
import { disputeMatchResult, reportMatchResult, withdrawMatchResultDispute } from "../match/result";
import { cancelMatch } from "../qstash/service";
import * as matchRepository from "../match/repository";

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
  it('projects the same revealed ranking and hidden-score preference on mock and server', async () => {
    const state = createReviewFixtureState(NOW);
    const match = state.matches.find(row => row.slug === 'review-squad-completed')!;
    match.status = 'settled';
    match.players = match.players.map(player => ({ ...player, attendance: 'present', isVerified: true }));
    const ids = match.players.flatMap(row => row.userId ? [row.userId] : []);
    state.currentUserId = ids[0]!;
    state.ratingsRevealedAt[match.id] = new Date(NOW.getTime() - 1000).toISOString();
    state.ratings = ids.slice(0, 3).flatMap((rateeId, i) => ids.slice(3, i === 2 ? 4 : 6).map(raterId => ({
      matchId: match.id, raterId, rateeId, stars: i === 2 ? 3.9 : 4.3, overall: ratingStarsToEngineScore(i === 2 ? 3.9 : 4.3) })));
    state.players.find(player => player.id === ids[1])!.showDayRating = false;
    await seedServer(state, match);
    await createPlayerService(harness.db).update(ids[1]!, { showDayRating: false });
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    const local = await mock.getMatch(match.id);
    const real = await server.get(match.id, state.currentUserId);
    expect(real.dayRanking).toEqual(local.dayRanking);
    expect(real.dayRanking?.find(row => row.userId === ids[1])).toMatchObject({ rank: 1, score: null, hidden: true });
    expect(real.recapRatings).toEqual(local.recapRatings);
    expect(await mock.listMatches()).toEqual(expect.arrayContaining([expect.not.objectContaining({ dayRanking: expect.anything() })]));
    const own = createMockApi({ ...state, currentUserId: ids[1]! });
    expect((await own.me()).showDayRating).toBe(false);
    expect((await own.getMatch(match.id)).dayRanking?.find(row => row.isViewer)?.score).toBe(8.6);
    expect((await server.get(match.id, ids[1]!)).dayRanking?.find(row => row.isViewer)?.score).toBe(8.6);
  });
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  function squadWorld(completed = false) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = first(state.squads.filter((squad) => squad.id === match.squad.id), "home squad");
    const away = first(state.squads.filter((squad) => squad.id !== home.id), "away squad");
    state.currentUserId = match.hostId;
    home.memberRoles = { ...home.memberRoles, [match.hostId]: "owner" };
    away.memberRoles = { ...away.memberRoles, [match.hostId]: "member", [away.createdBy]: "owner" };
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: NOW.toISOString() };
    match.teamMode = "none";
    match.status = completed ? "completed" : "filling";
    match.kickoffAt = new Date(NOW.getTime() + (completed ? -120 : 180) * 60_000).toISOString();
    match.lockedAt = completed ? new Date(NOW.getTime() - 130 * 60_000).toISOString() : null;
    match.minPlayers = 12;
    match.maxPlayers = 30;
    match.roles = [];
    match.lineup = { ...match.lineup, revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false };
    match.players = match.players.filter((player) => player.userId !== null).slice(0, 6).map((player, index) => ({
      ...player,
      squadId: index < 3 ? home.id : away.id,
      rsvp: "in" as const,
      isVerified: true,
      team: null,
      lineupSlot: null,
      checkedInAt: completed ? new Date(NOW.getTime() - 110 * 60_000).toISOString() : null,
    }));
    state.ratings = state.ratings.filter((rating) => rating.matchId !== match.id);
    delete state.ratingsRevealedAt[match.id];
    return { state, match, home, away };
  }

  async function sameErrorCode(mockRun: () => Promise<unknown>, serverRun: () => Promise<unknown>, code: string) {
    const mockError = await captureError(mockRun);
    const serverError = await captureError(serverRun);
    expect(mockError.code).toBe(code);
    expect(serverError.code).toBe(code);
  }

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
      lineupViewMode: player.lineupViewMode ?? "both",
      lineupViewRevision: player.lineupViewRevision ?? 0,
      allowCrossSquadRatings: player.allowCrossSquadRatings ?? false,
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
      opponentName: match.opponentName ?? null,
      homeMinPlayers: match.squadMatchSettings?.homeMinPlayers ?? null,
      awayMinPlayers: match.squadMatchSettings?.awayMinPlayers ?? null,
      homeSharesLineup: match.squadMatchSettings?.homeSharesLineup ?? null,
      awaySharesLineup: match.squadMatchSettings?.awaySharesLineup ?? null,
      squadSettingsRevision: match.squadMatchSettings?.revision ?? 0,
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
      guestJerseyNo: player.userId === null ? player.jerseyNo ?? null : null,
      guestPreferredPosition: player.userId === null ? player.preferredPositions?.[0] ?? null : null,
      rsvp: player.rsvp,
      rsvpAt: new Date(player.rsvpAt),
      source: player.source,
      isVerified: player.isVerified,
      checkedInAt: player.checkedInAt ? new Date(player.checkedInAt) : null,
      firstCommittedAt: player.firstCommittedAt ? new Date(player.firstCommittedAt) : null,
      arrangedArrivalAt: player.arrangedArrivalAt ? new Date(player.arrangedArrivalAt) : null,
      addedAfterFullTimeAt: player.addedAfterFullTimeAt ? new Date(player.addedAfterFullTimeAt) : null,
      attendance: player.attendance,
    })));
    const checkedInPlayers = match.players.filter((player) => player.checkedInAt !== null && player.userId !== null);
    if (checkedInPlayers.length > 0) {
      await harness.db.insert(events).values(checkedInPlayers.map((player) => ({
        kind: player.attendance === "late" ? "attendance.late" : "attendance.present",
        matchId: match.id,
        userId: player.userId,
        payload: { verificationSkipped: false },
      })));
    }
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

  function createdProjection(detail: MatchDetail) {
    return {
      status: detail.status,
      squad: detail.squad,
      awaySquad: detail.awaySquad ?? null,
      settings: detail.squadMatchSettings ?? null,
      response: detail.opponentResponse ?? null,
      hostId: detail.hostId,
      venue: detail.venue,
      kickoffAt: detail.kickoffAt,
      durationMin: detail.durationMin,
      minPlayers: detail.minPlayers,
      maxPlayers: detail.maxPlayers,
      teamMode: detail.teamMode,
      notes: detail.notes,
      opponentName: detail.opponentName ?? null,
      // The review fixture's in-memory player histories are not persisted as
      // historical match rows by seedServer, so expectedTurnout describes two
      // deliberately different prior worlds. Compare the creation-owned counts.
      counts: {
        confirmed: detail.counts.confirmed,
        guestsPending: detail.counts.guestsPending,
        checkedIn: detail.counts.checkedIn,
      },
      lineup: detail.lineup,
      players: detail.players.map(player => ({
        userId: player.userId, displayName: player.displayName, squadId: player.squadId ?? null,
        rsvp: player.rsvp, source: player.source, isVerified: player.isVerified,
        team: player.team, lineupSlot: player.lineupSlot,
      })),
      roles: detail.roles,
      viewer: detail.viewer,
    };
  }

  it.each(["ordinary", "off-app", "squad"] as const)("creates a %s match with the same initial projection", async kind => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const oldMatch = fillingMatch(state);
    const home = first(state.squads.filter(squad => squad.id === oldMatch.squad.id), "home squad");
    const away = first(state.squads.filter(squad => squad.id !== home.id), "away squad");
    away.visibility = "public";
    state.currentUserId = oldMatch.hostId;
    await seedServer(state, oldMatch);
    await harness.db.delete(matches).where(eq(matches.id, oldMatch.id));
    state.matches = [];
    const mock = createMockApi(state);
    const service = createMatchService(harness.db);
    const common = {
      venueId: oldMatch.venue.id,
      kickoffAt: new Date(NOW.getTime() + 3 * 60 * 60_000).toISOString(),
      durationMin: 90,
      maxPlayers: 18,
      teamMode: "none" as const,
      requiredRoles: ["ball" as const],
      notes: "Parity creation",
    };
    const [mockDetail, serverDetail] = kind === "squad"
      ? await Promise.all([
        mock.createSquadMatch({ ...common, homeSquadId: home.id, awaySquadId: away.id,
          homeMinPlayers: 6, shareLineupWithOpponent: false }),
        service.createSquadMatch({ ...common, homeSquadId: home.id, awaySquadId: away.id,
          homeMinPlayers: 6, shareLineupWithOpponent: false }, state.currentUserId),
      ])
      : await Promise.all([
        mock.createMatch({ ...common, squadId: home.id, minPlayers: 10,
          opponentName: kind === "off-app" ? "Alumni XI" : null }),
        service.create({ ...common, squadId: home.id, minPlayers: 10,
          opponentName: kind === "off-app" ? "Alumni XI" : null }, state.currentUserId),
      ]);
    expect(createdProjection(mockDetail)).toEqual(createdProjection(serverDetail));
  });

  it.each(["accept", "decline"] as const)("applies a successful squad invitation %s with the same projection", async action => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = first(state.squads.filter(squad => squad.id === match.squad.id), "home squad");
    const away = first(state.squads.filter(squad => squad.id !== home.id), "away squad");
    const controller = first(state.players.filter(player => player.id !== match.hostId), "away controller");
    home.memberIds = home.memberIds.filter(id => id !== controller.id);
    if (!away.memberIds.includes(controller.id)) away.memberIds.push(controller.id);
    away.memberRoles = { ...away.memberRoles, [controller.id]: "manager" };
    state.currentUserId = controller.id;
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.squadMatchSettings = {
      homeMinPlayers: 2, awayMinPlayers: null, homeConfirmed: 0, awayConfirmed: 0,
      homeSharesLineup: true, awaySharesLineup: true, revision: 0,
    };
    match.opponentResponse = { status: "pending", respondedAt: null };
    match.minPlayers = 2;
    match.maxPlayers = 12;
    match.kickoffAt = new Date(NOW.getTime() + 3 * 60 * 60_000).toISOString();
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    const mockDetail = action === "accept"
      ? await mock.acceptSquadMatch(match.id, { awayMinPlayers: 2, shareLineupWithOpponent: false })
      : await mock.declineSquadMatch(match.id);
    const serverDetail = action === "accept"
      ? await server.acceptSquadMatch(match.id, controller.id, { awayMinPlayers: 2, shareLineupWithOpponent: false })
      : await server.declineSquadMatch(match.id, controller.id);
    expect({
      status: mockDetail.status,
      response: mockDetail.opponentResponse,
      settings: mockDetail.squadMatchSettings,
      minPlayers: mockDetail.minPlayers,
      viewer: mockDetail.viewer,
    }).toEqual({
      status: serverDetail.status,
      response: serverDetail.opponentResponse,
      settings: serverDetail.squadMatchSettings,
      minPlayers: serverDetail.minPlayers,
      viewer: serverDetail.viewer,
    });
  });

  it.each(["ordinary", "off-app"] as const)("keeps %s host actions aligned across role, player, and cancellation writes", async kind => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    match.awaySquad = null;
    match.opponentResponse = null;
    match.squadMatchSettings = null;
    match.opponentName = kind === "off-app" ? "Alumni XI" : null;
    match.players = match.players.map(player => ({ ...player, squadId: null }));
    match.roles = [{ kind: "ball", isRequired: false, claimedBy: null }];
    state.currentUserId = match.hostId;
    await seedServer(state, match);
    await harness.db.insert(matchRoles).values({ matchId: match.id, kind: "ball", claimedBy: null, claimedAt: null });
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    let mockDetail = await mock.claimRole(match.id, { kind: "ball" });
    let serverDetail = await server.claimRole(match.id, { kind: "ball" }, state.currentUserId);
    expect(mockDetail.roles).toEqual(serverDetail.roles);
    mockDetail = await mock.releaseRole(match.id, { kind: "ball" });
    serverDetail = await server.releaseRole(match.id, { kind: "ball" }, state.currentUserId);
    expect(mockDetail.roles).toEqual(serverDetail.roles);

    const guestInput = { jerseyNo: 27, preferredPosition: "fwd" as const };
    mockDetail = await mock.addPlayer(match.id, guestInput);
    await addPlayer(harness.db, { matchId: match.id, hostId: state.currentUserId, ...guestInput, now: NOW });
    serverDetail = await server.get(match.id, state.currentUserId);
    const mockGuest = first(mockDetail.players.filter(player => player.displayName === "#27"), "mock guest");
    const serverGuest = first(serverDetail.players.filter(player => player.displayName === "#27"), "server guest");
    expect({ ...mockGuest, id: null, rsvpAt: null }).toEqual({ ...serverGuest, id: null, rsvpAt: null });
    mockDetail = await mock.removePlayer(match.id, mockGuest.id);
    await removePlayer(harness.db, { matchId: match.id, playerId: serverGuest.id, hostId: state.currentUserId, now: NOW });
    serverDetail = await server.get(match.id, state.currentUserId);
    expect(mockDetail.players.some(player => player.displayName === "#27")).toBe(false);
    expect(serverDetail.players.some(player => player.displayName === "#27")).toBe(false);

    mockDetail = await mock.cancelMatch(match.id);
    await cancelMatch(harness.db, null, { matchId: match.id, hostId: state.currentUserId, now: NOW });
    serverDetail = await server.get(match.id, state.currentUserId);
    expect({ status: mockDetail.status, viewer: mockDetail.viewer }).toEqual({
      status: serverDetail.status,
      viewer: serverDetail.viewer,
    });
  });

  it.each(["home", "away"] as const)("keeps accepted squad cancellation aligned from the %s chair", async side => {
    const { state, match, home, away } = squadWorld();
    const actorId = side === "home" ? match.hostId : away.createdBy;
    if (side === "away") {
      home.memberIds = home.memberIds.filter(id => id !== actorId);
      if (!away.memberIds.includes(actorId)) away.memberIds.push(actorId);
      away.memberRoles = { ...away.memberRoles, [actorId]: "owner" };
    }
    state.currentUserId = actorId;
    await seedServer(state, match);
    const mock = createMockApi(state);
    const actingSquadId = side === "home" ? home.id : away.id;
    const mockDetail = await mock.cancelMatch(match.id, { actingSquadId });
    await cancelMatch(harness.db, null, { matchId: match.id, hostId: actorId, actingSquadId, now: NOW });
    const serverDetail = await createMatchService(harness.db).get(match.id, actorId, actingSquadId);
    expect({ status: mockDetail.status, response: mockDetail.opponentResponse }).toEqual({
      status: serverDetail.status,
      response: serverDetail.opponentResponse,
    });
  });

  it.each((["ordinary", "off-app", "squad"] as const).flatMap(kind =>
    (["kickoff", "planned", "explicit"] as const).map(mode => ({ kind, mode }))))("keeps $kind attendance vouch outcomes aligned ($mode)", async ({ kind, mode }) => {
    const world = kind === "squad"
      ? squadWorld(true)
      : (() => {
        const state = createReviewFixtureState(NOW);
        return { state, match: completedMatch(state) };
      })();
    const { state, match } = world;
    match.status = "completed";
    delete state.ratingsRevealedAt[match.id];
    if (kind !== "squad") {
      match.awaySquad = null;
      match.opponentResponse = null;
      match.squadMatchSettings = null;
      match.opponentName = kind === "off-app" ? "Alumni XI" : null;
      match.players = match.players.map(player => ({ ...player, squadId: null }));
    }
    state.matches = [match];
    state.currentUserId = match.hostId;
    const subject = first(match.players.filter(player => player.userId !== match.hostId), "vouch subject");
    subject.attendance = "no_show";
    subject.checkedInAt = null;
    subject.firstCommittedAt = new Date(Date.parse(match.kickoffAt) - 60_000).toISOString();
    subject.arrangedArrivalAt = mode === 'planned' ? new Date(Date.parse(match.kickoffAt) + 20 * 60_000).toISOString() : null;
    const arrivedAt = mode === 'explicit' ? new Date(Date.parse(match.kickoffAt) + 10 * 60_000) : undefined;
    const expectedAt = arrivedAt?.toISOString() ?? subject.arrangedArrivalAt ?? match.kickoffAt;
    await seedServer(state, match);
    const mockDetail = await createMockApi(state).vouchForPlayer(match.id, subject.id, arrivedAt ? { arrivedAt: arrivedAt.toISOString() } : {});
    expect(await vouchAttendance(harness.db, {
      matchId: match.id, playerId: subject.id, reporterId: match.hostId, arrivedAt, now: NOW,
    })).toBe("vouch");
    const serverDetail = await createMatchService(harness.db).get(match.id, match.hostId);
    const expected = { attendance: mode === 'explicit' ? 'late' : 'present', checkedInAt: expectedAt };
    expect(mockDetail.players.find(player => player.id === subject.id)).toMatchObject(expected);
    expect(serverDetail.players.find(player => player.id === subject.id)).toMatchObject(expected);
  });

  it("keeps account and per-match lineup view writes in squad-match parity", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const state = createReviewFixtureState(NOW);
    const match = fillingMatch(state);
    const home = first(state.squads.filter(squad => squad.id === match.squad.id), "home squad");
    const away = first(state.squads.filter(squad => squad.id !== home.id), "away squad");
    state.currentUserId = match.hostId;
    home.memberRoles = { ...home.memberRoles, [match.hostId]: "owner" };
    match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
    match.opponentResponse = { status: "accepted", respondedAt: NOW.toISOString() };
    match.squadMatchSettings = {
      homeMinPlayers: 2, awayMinPlayers: 2, homeConfirmed: 0, awayConfirmed: 0,
      homeSharesLineup: true, awaySharesLineup: true, revision: 0,
    };
    match.minPlayers = 4;
    match.maxPlayers = 12;
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    const mockProfile = await mock.updateAccountLineupView({ mode: "ours", expectedPreferenceRevision: 0 });
    const serverRevision = await updateAccountLineupView(harness.db, state.currentUserId,
      { mode: "ours", expectedPreferenceRevision: 0 });
    const serverProfile = await createPlayerService(harness.db).getMine(state.currentUserId);
    expect({ mode: mockProfile.lineupViewMode, revision: mockProfile.lineupViewRevision }).toEqual({
      mode: serverProfile.lineupViewMode,
      revision: serverRevision,
    });

    const input = { sideSquadId: home.id, mode: "both" as const, expectedPreferenceRevision: 1 };
    const mockDetail = await mock.updateMatchLineupView(match.id, input);
    expect(await updateMatchLineupView(harness.db, state.currentUserId, match.id, input)).toBe(2);
    const serverDetail = await server.get(match.id, state.currentUserId, home.id);
    expect({ preference: mockDetail.lineup.preference, viewer: mockDetail.viewer }).toEqual({
      preference: serverDetail.lineup.preference,
      viewer: serverDetail.viewer,
    });
  });

  it.each(["home", "away"] as const)("Slice 3: %s suspension closes every touched ingress/decision write", async (side) => {
    for (const operation of ["rsvp", "add", "tap", "approve", "reject", "transfer", "rate"] as const) {
      await harness.reset();
      const { state, match, home, away } = squadWorld(operation === "rate");
      if (operation === "rate") state.currentUserId = first(match.players, "rater").userId!;
      const peer = first(match.players.filter((row) => row.userId !== state.currentUserId && row.squadId === home.id), "home peer");
      const guest = { ...first(match.players, "guest template"),
        id: "90000000-0000-4000-8000-000000000031", userId: null,
        source: "web_guest" as const, squadId: home.id, isVerified: false,
        displayName: "Pending control", checkedInAt: null };
      match.players.push(guest);
      let mock = createMockApi(state);
      const runMock = () => {
        switch (operation) {
          case "rsvp": return mock.setRsvp(match.id, { rsvp: "out", squadId: home.id });
          case "add": return mock.addPlayer(match.id, { name: "Controller control", squadId: home.id });
          case "tap": return mock.tapInAsGuest(match.slug, { name: "Public control", squadId: home.id });
          case "approve": return mock.approveGuest(match.id, guest.id);
          case "reject": return mock.rejectGuest(match.id, guest.id);
          case "transfer": return mock.transferHost(match.id, { nomineeId: peer.userId! });
          case "rate": return mock.ratePlayer(match.id, peer.id, { stars: 4 });
        }
      };
      const runServer = () => {
        const args = { matchId: match.id, hostId: state.currentUserId, now: NOW };
        switch (operation) {
          case "rsvp": return setRsvp(harness.db, { ...args, userId: state.currentUserId, requested: "out", squadId: home.id });
          case "add": return addPlayer(harness.db, { ...args, name: "Controller control", squadId: home.id });
          case "tap": return tapInAsGuest(harness.db, match.slug, { name: "Public control", squadId: home.id });
          case "approve": return approveGuest(harness.db, { ...args, playerId: guest.id });
          case "reject": return rejectGuest(harness.db, { ...args, playerId: guest.id });
          case "transfer": return dropHostAndTransfer(harness.db, { ...args, nomineeId: peer.userId! });
          case "rate": return submitRating(harness.db, { matchId: match.id, playerId: peer.id, raterId: state.currentUserId, input: { stars: 4 }, now: NOW });
        }
      };
      // Otherwise-eligible controls prevent refusal through an unrelated fixture defect.
      await seedServer(state, match);
      await runMock();
      await runServer();
      await harness.reset();
      (side === "home" ? home : away).suspendedAt = NOW.toISOString();
      await seedServer(state, match);
      mock = createMockApi(state);
      const storedMatch = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      const storedRoster = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
      const storedRatings = await harness.db.select().from(ratings).where(eq(ratings.matchId, match.id));
      await sameErrorCode(runMock, runServer, "not_found");
      expect(await harness.db.select().from(matches).where(eq(matches.id, match.id)), operation).toEqual(storedMatch);
      expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id)), operation).toEqual(storedRoster);
      expect(await harness.db.select().from(ratings).where(eq(ratings.matchId, match.id)), operation).toEqual(storedRatings);
    }
  });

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

  /**
   * #328. A reveal clamps each rating to within a star of the median before averaging, and both
   * implementations must reach the same numbers. Staged as the case the rule exists for — one
   * grudge (4.5, 4.5, 1) — so a side still on the plain mean would read 3.3 here, not 4.2.
   */
  it("#328: a reveal applies the median-anchored day rating identically on mock and server", async () => {
    const state = createReviewFixtureState(NOW);
    const match = state.matches.find(row => row.slug === 'review-squad-completed')!;
    match.status = 'completed';
    match.players = match.players.map(player => ({ ...player, attendance: 'present', isVerified: true }));
    const ids = match.players.flatMap(row => row.userId ? [row.userId] : []);
    state.currentUserId = ids[0]!;
    delete state.ratingsRevealedAt[match.id];
    const grudge = [4.5, 4.5, 1];
    state.ratings = [
      ...ids.slice(1, 4).map((raterId, i) => ({ matchId: match.id, raterId, rateeId: ids[0]!, stars: grudge[i]!, overall: Math.round(ratingStarsToEngineScore(grudge[i]!)) })),
      ...[ids[0]!, ids[2]!, ids[3]!].map(raterId => ({ matchId: match.id, raterId, rateeId: ids[1]!, stars: 4, overall: Math.round(ratingStarsToEngineScore(4)) })),
    ];
    await seedServer(state, match);
    const end = Date.parse(match.endedAt ?? match.kickoffAt) + (match.endedAt ? 0 : match.durationMin * 60_000);
    const at = new Date(Math.max(NOW.getTime() + 61 * 60_000, end + 24 * 60 * 60_000 + 60_000));
    const mock = createMockApi(state);
    mock.advanceTo(at);
    await mock.revealRatings(match.id);
    await revealRatings(harness.db, { matchId: match.id, now: at });
    const local = await mock.getMatch(match.id);
    const real = await createMatchService(harness.db).get(match.id, state.currentUserId);
    expect(real.ratingReceived).toMatchObject({ status: 'revealed', averageStars: 4.2 });
    expect(local.ratingReceived).toEqual(real.ratingReceived);
    expect(real.dayRanking).toEqual(local.dayRanking);
    expect(real.dayRanking?.find(row => row.isViewer)?.formDirection).toBe('up');
    expect(real.recapRatings).toEqual(local.recapRatings);
  });

  /**
   * #279 fix 1. Home now decides "was this played" from the summary, so `counts.attended` has to
   * agree — and has to be non-trivial, or this compares two zeros. Staged as the case the field
   * exists for: attendance recorded (here a player marked present) with nobody tapping check-in.
   * Read through `list` and parsed with the wire schema, which is the path Home takes; a field the
   * schema forgot would be stripped there and this would fail.
   */
  it("#279: a summary counts attendance recorded without a check-in on both implementations", async () => {
    const state = createReviewFixtureState(NOW);
    const match = completedMatch(state);
    const present = first(match.players.filter((player) => player.userId !== state.currentUserId), "attendee");
    for (const player of match.players) {
      player.checkedInAt = null;
      player.attendance = player === present ? "present" : "unknown";
    }
    await seedServer(state, match);

    const counts = (rows: readonly unknown[]) => {
      const row = first(matchSummarySchema.array().parse(rows).filter((summary) => summary.id === match.id), "listed match");
      return { checkedIn: row.counts.checkedIn, attended: row.counts.attended };
    };
    const mockCounts = counts(await createMockApi(state).listMatches());
    const serverCounts = counts(await createMatchService(harness.db).list(state.currentUserId));

    expect(mockCounts).toEqual({ checkedIn: 0, attended: 1 });
    expect(serverCounts).toEqual(mockCounts);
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

  it.each(["pending", "accepted", "declined", "ordinary"] as const)(
    "Slice 3: %s public guest partitions reject invalid input without leaving a row",
    async (response) => {
      const { state, match, home, away } = squadWorld();
      if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
      away.memberRoles = { ...away.memberRoles, [state.currentUserId]: "manager" };
      match.opponentResponse = response === "ordinary" ? null : { status: response, respondedAt: response === "pending" ? null : NOW.toISOString() };
      if (response === "ordinary") match.awaySquad = null;
      if (response !== "accepted") match.players = match.players.filter((row) => row.squadId === home.id)
        .map((row) => ({ ...row, squadId: response === "ordinary" ? null : home.id }));
      await seedServer(state, match);
      const mock = createMockApi(state);
      const invalidChoices = response === "pending"
        ? [away.id, MISSING_PLAYER_ID]
        : response === "ordinary" ? [home.id] : [MISSING_PLAYER_ID];
      for (const squadId of invalidChoices) {
        const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
        await sameErrorCode(
          () => mock.tapInAsGuest(match.slug, { name: "Rejected partition", squadId }),
          () => tapInAsGuest(harness.db, match.slug, { name: "Rejected partition", squadId }),
          response === "declined" ? "rsvp_closed" : "validation_failed",
        );
        expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(before);
      }
      if (response === "accepted" || response === "declined") {
        await sameErrorCode(
          () => mock.tapInAsGuest(match.slug, { name: "Missing partition" }),
          () => tapInAsGuest(harness.db, match.slug, { name: "Missing partition" }),
          response === "declined" ? "rsvp_closed" : "validation_failed",
        );
      }
      const validSides = response === "accepted" ? [home.id, away.id]
        : response === "declined" ? [] : [undefined];
      for (const [index, squadId] of validSides.entries()) {
        const name = "Valid partition " + index;
        const input = { name, ...(squadId ? { squadId } : {}) };
        await mock.tapInAsGuest(match.slug, input);
        await tapInAsGuest(harness.db, match.slug, input);
        const expectedSide = response === "ordinary" ? null : squadId ?? home.id;
        const mockRow = (await mock.getMatch(match.id)).players.find((row) => row.displayName === name);
        const serverRow = (await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id)))
          .find((row) => row.guestName === name);
        expect(mockRow).toMatchObject({ squadId: expectedSide, isVerified: false });
        expect(serverRow).toMatchObject({ squadId: expectedSide, isVerified: false });
      }
    },
  );

  it.each([false, true])("Slice 3: controller-add omission with dual control=%s", async (dual) => {
    const { state, match, home, away } = squadWorld();
    if (dual) {
      if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
      away.memberRoles = { ...away.memberRoles, [state.currentUserId]: "manager" };
    }
    await seedServer(state, match);
    const mock = createMockApi(state);
    const name = "Inferred controller friend";
    if (dual) {
      await sameErrorCode(
        () => mock.addPlayer(match.id, { name }),
        () => addPlayer(harness.db, { matchId: match.id, hostId: state.currentUserId, name, now: NOW }),
        "validation_failed",
      );
    } else {
      expect((await mock.addPlayer(match.id, { name })).players.find((row) => row.displayName === name)?.squadId).toBe(home.id);
      await addPlayer(harness.db, { matchId: match.id, hostId: state.currentUserId, name, now: NOW });
      expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id)))
        .find((row) => row.guestName === name)?.squadId).toBe(home.id);
    }
  });

  it("Slice 3: dual controllers can see and decide requests on both persisted sides", async () => {
    const { state, match, home, away } = squadWorld();
    if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
    away.memberRoles = { ...away.memberRoles, [state.currentUserId]: "manager" };
    const template = first(match.players, "guest template");
    const homeGuest = { ...template, id: "90000000-0000-4000-8000-000000000021", userId: null, displayName: "Dual home pending", source: "web_guest" as const, isVerified: false, squadId: home.id };
    const awayGuest = { ...homeGuest, id: "90000000-0000-4000-8000-000000000022", displayName: "Dual away pending", squadId: away.id };
    match.players.push(homeGuest, awayGuest);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, state.currentUserId)]) {
      expect(detail.counts.guestsPending).toBe(2);
      expect(detail.players.some((row) => row.id === homeGuest.id)).toBe(true);
      expect(detail.players.some((row) => row.id === awayGuest.id)).toBe(true);
    }
    await mock.approveGuest(match.id, awayGuest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: awayGuest.id, hostId: state.currentUserId, now: NOW });
    await mock.rejectGuest(match.id, homeGuest.id);
    await rejectGuest(harness.db, { matchId: match.id, playerId: homeGuest.id, hostId: state.currentUserId, now: NOW });
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, state.currentUserId)]) {
      expect(detail.players.find((row) => row.id === awayGuest.id)).toMatchObject({ squadId: away.id, isVerified: true });
      expect(detail.players.some((row) => row.id === homeGuest.id)).toBe(false);
    }
  });

  it("Slice 3: ambiguous RSVP is refused and a selected side survives later conflicting input", async () => {
    const { state, match, home, away } = squadWorld();
    const newcomer = first(state.players.filter((player) =>
      !match.players.some((row) => row.userId === player.id)), "new roster member");
    for (const squad of [home, away]) {
      if (!squad.memberIds.includes(newcomer.id)) squad.memberIds.push(newcomer.id);
    }
    state.currentUserId = newcomer.id;
    await seedServer(state, match);
    const mock = createMockApi(state);
    await sameErrorCode(
      () => mock.setRsvp(match.id, { rsvp: "in" }),
      () => setRsvp(harness.db, { matchId: match.id, userId: newcomer.id, requested: "in", now: NOW }),
      "validation_failed",
    );
    await mock.setRsvp(match.id, { rsvp: "in", squadId: away.id });
    await setRsvp(harness.db, { matchId: match.id, userId: newcomer.id, requested: "in", squadId: away.id, now: NOW });
    await sameErrorCode(
      () => mock.setRsvp(match.id, { rsvp: "in", squadId: home.id }),
      () => setRsvp(harness.db, { matchId: match.id, userId: newcomer.id, requested: "in", squadId: home.id, now: NOW }),
      "validation_failed",
    );
    const mockRow = (await mock.getMatch(match.id)).players.find((row) => row.userId === newcomer.id);
    const serverRow = (await createMatchService(harness.db).get(match.id, newcomer.id)).players
      .find((row) => row.userId === newcomer.id);
    expect(mockRow).toMatchObject({ squadId: away.id, rsvp: "in" });
    expect(serverRow).toMatchObject({ squadId: away.id, rsvp: "in" });
  });

  it("Slice 3: controller-add and public guest ingress preserve selected sides", async () => {
    const { state, match, home, away } = squadWorld();
    await seedServer(state, match);
    const mock = createMockApi(state);
    await sameErrorCode(
      () => mock.addPlayer(match.id, { name: "Wrong-side friend", squadId: away.id }),
      () => addPlayer(harness.db, { matchId: match.id, hostId: state.currentUserId, name: "Wrong-side friend", squadId: away.id, now: NOW }),
      "validation_failed",
    );
    const added = await mock.addPlayer(match.id, { name: "Home friend", squadId: home.id });
    await addPlayer(harness.db, { matchId: match.id, hostId: state.currentUserId, name: "Home friend", squadId: home.id, now: NOW });
    expect(added.players.find((row) => row.displayName === "Home friend")?.squadId).toBe(home.id);
    const publicInput = { name: "Away public guest", squadId: away.id };
    await sameErrorCode(
      () => mock.tapInAsGuest(match.slug, { name: "Ambiguous public guest" }),
      () => tapInAsGuest(harness.db, match.slug, { name: "Ambiguous public guest" }),
      "validation_failed",
    );
    await mock.tapInAsGuest(match.slug, publicInput);
    await tapInAsGuest(harness.db, match.slug, publicInput);
    const rows = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    expect(rows.find((row) => row.guestName === "Home friend")?.squadId).toBe(home.id);
    expect(rows.find((row) => row.guestName === publicInput.name)).toMatchObject({ squadId: away.id, isVerified: false });
    // Public rosters show the guest's unverified marker; controller detail filtering is separate.
    for (const publicRead of [await mock.getPublicMatch(match.slug), await getPublicMatch(harness.db, match.slug)]) {
      expect(publicRead.players.find((row) => row.displayName === publicInput.name))
        .toMatchObject({ isVerified: false });
    }
  });

  it("Slice 3: a confirmed RSVP keeps its played side after membership moves, including withdrawal", async () => {
    const { state, match, home, away } = squadWorld();
    const player = first(match.players.filter(p => p.userId !== match.hostId && p.squadId === home.id), "confirmed home player");
    expect(player.rsvp).toBe("in");
    expect(player.isVerified).toBe(true);
    state.currentUserId = player.userId!;
    home.memberIds = home.memberIds.filter(id => id !== state.currentUserId);
    if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
    await seedServer(state, match);
    const mock = createMockApi(state);
    await mock.setRsvp(match.id, { rsvp: "conditional" });
    await setRsvp(harness.db, { matchId: match.id, userId: state.currentUserId, requested: "conditional", now: NOW });
    await sameErrorCode(() => mock.setRsvp(match.id, { rsvp: "in", squadId: away.id }),
      () => setRsvp(harness.db, { matchId: match.id, userId: state.currentUserId, requested: "in", squadId: away.id, now: NOW }),
      "validation_failed");
    for (const detail of [await mock.getMatch(match.id), await createMatchService(harness.db).get(match.id, state.currentUserId)]) {
      expect(detail.players.find(p => p.id === player.id)).toMatchObject({ squadId: home.id, rsvp: "conditional" });
    }
    await mock.setRsvp(match.id, { rsvp: "out" });
    await setRsvp(harness.db, { matchId: match.id, userId: state.currentUserId, requested: "out", now: NOW });
    for (const detail of [await mock.getMatch(match.id), await createMatchService(harness.db).get(match.id, state.currentUserId)]) {
      expect(detail.players.find(p => p.id === player.id)).toMatchObject({ squadId: home.id, rsvp: "out" });
    }
    await sameErrorCode(() => mock.setRsvp(match.id, { rsvp: "in" }),
      () => setRsvp(harness.db, { matchId: match.id, userId: state.currentUserId, requested: "in", now: NOW }),
      "validation_failed");
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, player.id)))[0])
      .toMatchObject({ squadId: home.id, rsvp: "out" });
  });

  it("Slice 3: pending guest visibility, approval and rejection stay on the controller's side", async () => {
    const { state, match, home, away } = squadWorld();
    const actor = first(state.players.filter((player) => player.id === away.createdBy), "away controller");
    home.memberIds = home.memberIds.filter((id) => id !== actor.id);
    state.currentUserId = actor.id;
    const template = first(match.players, "roster template");
    const homeGuest = { ...template, id: "90000000-0000-4000-8000-000000000011", userId: null, displayName: "Home pending", source: "web_guest" as const, isVerified: false, squadId: home.id };
    const awayGuest = { ...homeGuest, id: "90000000-0000-4000-8000-000000000012", displayName: "Away pending", squadId: away.id };
    const rejectedGuest = { ...awayGuest, id: "90000000-0000-4000-8000-000000000013", displayName: "Away reject control" };
    match.players.push(homeGuest, awayGuest, rejectedGuest);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, actor.id)]) {
      expect(detail.players.some((row) => row.id === homeGuest.id)).toBe(false);
      expect(detail.players.some((row) => row.id === awayGuest.id)).toBe(true);
    }
    for (const detail of [await mock.getMatchBySlug(match.slug), await server.getBySlug(match.slug, actor.id)]) {
      expect(detail.players.some((row) => row.id === homeGuest.id)).toBe(false);
      expect(detail.players.some((row) => row.id === awayGuest.id)).toBe(true);
      expect(detail.counts.guestsPending).toBe(2);
    }
    const mockSummary = (await mock.listMatches()).find((row) => row.id === match.id);
    const serverSummary = (await server.list(actor.id)).find((row) => row.id === match.id);
    expect(mockSummary?.counts.guestsPending).toBe(2);
    expect(serverSummary?.counts.guestsPending).toBe(2);
    await sameErrorCode(
      () => mock.approveGuest(match.id, homeGuest.id),
      () => approveGuest(harness.db, { matchId: match.id, playerId: homeGuest.id, hostId: actor.id, now: NOW }),
      "not_found",
    );
    await sameErrorCode(
      () => mock.rejectGuest(match.id, homeGuest.id),
      () => rejectGuest(harness.db, { matchId: match.id, playerId: homeGuest.id, hostId: actor.id, now: NOW }),
      "not_found",
    );
    await mock.approveGuest(match.id, awayGuest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: awayGuest.id, hostId: actor.id, now: NOW });
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, actor.id)]) {
      expect(detail.players.find((row) => row.id === awayGuest.id)).toMatchObject({ isVerified: true, squadId: away.id });
    }
    await mock.rejectGuest(match.id, rejectedGuest.id);
    await rejectGuest(harness.db, { matchId: match.id, playerId: rejectedGuest.id, hostId: actor.id, now: NOW });
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, actor.id)]) {
      expect(detail.players.some((row) => row.id === rejectedGuest.id)).toBe(false);
    }
  });

  it("Slice 3: generated lineups agree exactly and cross-side edits fail", async () => {
    const { state, match } = squadWorld();
    const template = first(match.players, "unverified lineup control");
    const pending = { ...template, id: "90000000-0000-4000-8000-000000000023", userId: null, displayName: "Unverified lineup control", source: "web_guest" as const, isVerified: false, squadId: match.squad.id };
    match.players.push(pending);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const generated = await mock.generateLineup(match.id, { expectedRevision: 0 });
    await generateLineup(harness.db, { matchId: match.id, hostId: state.currentUserId, input: { expectedRevision: 0 }, now: NOW }, null);
    const stored = await createMatchService(harness.db).get(match.id, state.currentUserId);
    const assignment = (detail: MatchDetail) => detail.players.map((row) => ({ id: row.id, team: row.team, slot: row.lineupSlot }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(assignment(generated)).toEqual(assignment(stored));
    expect(generated.players.filter((row) => row.isVerified).every((row) => row.team === (row.squadId === match.squad.id ? "a" : "b"))).toBe(true);
    expect(generated.players.find((row) => row.id === pending.id)?.team).toBeNull();
    expect(generated.counts.confirmed).toBe(6);
    expect(stored.counts.confirmed).toBe(6);
    const assignments = generated.players.flatMap((row) => row.team && row.lineupSlot
      ? [{ playerId: row.id, team: row.team, slot: row.lineupSlot }] : []);
    const validInput = { expectedRevision: generated.lineup.revision, assignments };
    const saved = await mock.saveLineup(match.id, validInput);
    await saveLineup(harness.db, { matchId: match.id, hostId: state.currentUserId, input: validInput, now: NOW }, null);
    expect(assignment(saved)).toEqual(assignment(await createMatchService(harness.db).get(match.id, state.currentUserId)));
    // Swap complete sides: slot uniqueness, contiguous ordinals and headcounts remain valid.
    // Only the persisted-side rule can refuse this otherwise valid save.
    for (const crossed of assignments) crossed.team = crossed.team === "a" ? "b" : "a";
    const input = { expectedRevision: saved.lineup.revision, assignments };
    await sameErrorCode(
      () => mock.saveLineup(match.id, input),
      () => saveLineup(harness.db, { matchId: match.id, hostId: state.currentUserId, input, now: NOW }, null),
      "lineup_conflict",
    );
  });

  it.each(["home", "away"] as const)(
    "generates and refreshes only the %s chair's side while the other side stays unstarted",
    async side => {
      const { state, match, home, away } = squadWorld();
      match.squadMatchSettings = {
        homeMinPlayers: 4, awayMinPlayers: 4, homeConfirmed: 3, awayConfirmed: 3,
        homeSharesLineup: true, awaySharesLineup: true, revision: 0,
      };
      match.lineup = { ...match.lineup, sideSources: { home: null, away: null } };
      const settings = match.squadMatchSettings;
      if (!settings) throw new Error("Parity fixture needs squad match settings");
      const sideSquadId = side === "home" ? home.id : away.id;
      const otherSquadId = side === "home" ? away.id : home.id;
      const changingPlayer = first(match.players.filter(row =>
        row.squadId === sideSquadId && row.userId !== null && row.userId !== match.hostId), `${side} chair`);
      const chairId = changingPlayer.userId!;
      const chairSquad = side === "home" ? home : away;
      if (!chairSquad.memberIds.includes(chairId)) chairSquad.memberIds.push(chairId);
      chairSquad.memberRoles = { ...chairSquad.memberRoles, [chairId]: "manager" };
      state.currentUserId = chairId;
      await seedServer(state, match);
      const mock = createMockApi(state);
      const server = createMatchService(harness.db);
      const input = {
        sideSquadId,
        expectedRevision: 0,
        expectedSettingsRevision: settings.revision,
      };

      await mock.generateSideLineup(match.id, input);
      await generateSideLineup(harness.db, {
        matchId: match.id, actorId: chairId, input, now: NOW,
      }, null);

      const projection = (detail: MatchDetail) => ({
        revision: detail.lineup.revision,
        sources: detail.lineup.sideSources,
        generated: detail.players.filter(row => row.squadId === sideSquadId).map(row => ({
          id: row.id, rsvp: row.rsvp, team: row.team, slot: row.lineupSlot,
        })).sort((left, right) => left.id.localeCompare(right.id)),
        unstarted: detail.players.filter(row => row.squadId === otherSquadId).map(row => ({
          id: row.id, rsvp: row.rsvp, team: row.team, slot: row.lineupSlot,
        })).sort((left, right) => left.id.localeCompare(right.id)),
      });
      const generated = [
        await mock.getMatch(match.id, sideSquadId),
        await server.get(match.id, chairId, sideSquadId),
      ];
      expect(projection(generated[0]!)).toEqual(projection(generated[1]!));
      for (const detail of generated) {
        expect(detail.lineup.sideSources).toEqual(side === "home"
          ? { home: "generated", away: null }
          : { home: null, away: "generated" });
        expect(detail.players.filter(row => row.squadId === sideSquadId)
          .every(row => row.team === (side === "home" ? "a" : "b") && row.lineupSlot !== null)).toBe(true);
        expect(detail.players.filter(row => row.squadId === otherSquadId)
          .every(row => row.team === null && row.lineupSlot === null)).toBe(true);
      }

      const changedAt = new Date(NOW.getTime() + 60_000);
      mock.advanceTo(changedAt);
      await mock.setRsvp(match.id, { rsvp: "out", squadId: sideSquadId });
      await setRsvp(harness.db, {
        matchId: match.id, userId: changingPlayer.userId!, requested: "out",
        squadId: sideSquadId, now: changedAt,
      });
      const refreshed = [
        await mock.getMatch(match.id, sideSquadId),
        await server.get(match.id, chairId, sideSquadId),
      ];
      expect(projection(refreshed[0]!)).toEqual(projection(refreshed[1]!));
      for (const detail of refreshed) {
        expect(detail.lineup.revision).toBe(generated[0]!.lineup.revision + 1);
        expect(detail.lineup.sideSources).toEqual(side === "home"
          ? { home: "generated", away: null }
          : { home: null, away: "generated" });
        expect(detail.players.find(row => row.id === changingPlayer.id)).toMatchObject({
          rsvp: "out", team: null, lineupSlot: null,
        });
        const remainingGeneratedSide = detail.players.filter(row =>
          row.squadId === sideSquadId && row.rsvp === "in");
        expect(remainingGeneratedSide).toHaveLength(2);
        expect(remainingGeneratedSide.every(row =>
          row.team === (side === "home" ? "a" : "b") && row.lineupSlot !== null)).toBe(true);
        expect(detail.players.filter(row => row.squadId === otherSquadId)
          .every(row => row.team === null && row.lineupSlot === null)).toBe(true);
      }
    },
  );

  it("Slice 3: declined conversion removes only away rows and normalizes surviving home rows", async () => {
    const { state, match, home, away } = squadWorld();
    match.opponentResponse = { status: "declined", respondedAt: NOW.toISOString() };
    await seedServer(state, match);
    const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    expect(before.filter(row => row.squadId === away.id)).toHaveLength(3);
    const surviving = before.filter(row => row.squadId === home.id).map(row => row.id).sort();
    expect(surviving).toHaveLength(3);
    const mock = createMockApi(state);
    const details = [await mock.convertSquadMatch(match.id, { teamMode: "auto" }),
      await createMatchService(harness.db).convertSquadMatch(match.id, { teamMode: "auto" }, match.hostId)];
    for (const detail of details) {
      expect(detail).toMatchObject({ awaySquad: null, opponentResponse: null, teamMode: "auto" });
      expect(detail.players.map(row => row.id).sort()).toEqual(surviving);
      expect(detail.players.every(row => row.squadId === null)).toBe(true);
    }
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(stored).toMatchObject({ awaySquadId: null, awaySquadAcceptedAt: null, awaySquadDeclinedAt: null, teamMode: "auto" });
  });

  it.each(["pending-opponent", "missing-away", "required-role"] as const)("Slice 3: approval cannot bypass the %s lock boundary", async boundary => {
    const { state, match, home, away } = squadWorld();
    match.minPlayers = 3;
    if (boundary === "pending-opponent") match.opponentResponse = { status: "pending", respondedAt: null };
    if (boundary === "missing-away") for (const row of match.players.filter(row => row.squadId === away.id)) {
      row.userId = null; row.source = "web_guest"; row.isVerified = false;
    }
    if (boundary === "required-role") match.roles = [{ kind: "ball", isRequired: true, claimedBy: null }];
    const guest = { ...first(match.players, "approval guard guest"),
      id: "90000000-0000-4000-8000-000000000034", userId: null,
      source: "web_guest" as const, displayName: "Guard guest", squadId: home.id, isVerified: false };
    match.players.push(guest);
    await seedServer(state, match);
    if (boundary === "required-role") await harness.db.insert(matchRoles).values({ matchId: match.id, kind: "ball", isRequired: true });
    const mock = createMockApi(state);
    await mock.approveGuest(match.id, guest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: guest.id, hostId: match.hostId, now: NOW });
    for (const detail of [await mock.getMatch(match.id), await createMatchService(harness.db).get(match.id, match.hostId)]) {
      expect(detail.players.find(row => row.id === guest.id)).toMatchObject({ isVerified: true, squadId: home.id });
      expect(detail.counts.confirmed).toBeGreaterThanOrEqual(match.minPlayers);
      expect(detail.status).toBe("filling");
      expect(detail.lockedAt).toBeNull();
      expect(detail.lineup.generated).toBe(false);
    }
  });

  it.each([null, "gk", "def", "mid", "fwd"] as const)("Slice 3: approving the threshold guest atomically locks and generates independent fixed sides (guest preference %s)", async (preferredPosition) => {
    const { state, match, home } = squadWorld();
    match.minPlayers = 7;
    const keepers = [match.players[0]!, match.players[3]!];
    for (const profile of state.players) {
      profile.positions = keepers.some(row => row.userId === profile.id) ? ["gk"] : ["fwd"];
      profile.rating = keepers.some(row => row.userId === profile.id) ? 10 : 90;
    }
    const guest = { ...first(match.players, "threshold guest template"),
      id: "90000000-0000-4000-8000-000000000033", userId: null,
      source: "web_guest" as const, displayName: "Threshold guest",
      preferredPositions: preferredPosition ? [preferredPosition] : [],
      squadId: home.id, isVerified: false, team: null, lineupSlot: null };
    match.players.push(guest);
    await seedServer(state, match);
    const [storedGuest] = await harness.db.select({ preferredPosition: matchPlayers.guestPreferredPosition })
      .from(matchPlayers).where(eq(matchPlayers.id, guest.id));
    expect(storedGuest?.preferredPosition).toBe(preferredPosition);
    const seedSnapshot = JSON.stringify(state);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);
    for (const detail of [await mock.getMatch(match.id), await server.get(match.id, state.currentUserId)]) {
      expect(detail.counts.confirmed).toBe(6);
      expect(detail.status).toBe("filling");
      expect(detail.lockedAt).toBeNull();
      expect(detail.lineup.generated).toBe(false);
      expect(detail.players.find(row => row.id === guest.id)).toMatchObject({ isVerified: false, team: null });
    }
    await mock.approveGuest(match.id, guest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: guest.id, hostId: state.currentUserId, now: NOW });
    const details = [await mock.getMatch(match.id), await server.get(match.id, state.currentUserId)];
    const assignments = (detail: MatchDetail) => detail.players.map(row => ({ id: row.id, squadId: row.squadId, team: row.team, slot: row.lineupSlot })).sort((a, b) => a.id.localeCompare(b.id));
    expect(assignments(details[0]!)).toEqual(assignments(details[1]!));
    for (const detail of details) {
      expect(detail.counts.confirmed).toBe(7);
      expect(detail.status).toBe("locked");
      expect(detail.lockedAt).toBe(NOW.toISOString());
      expect(detail.lineup.generated).toBe(true);
      expect(detail.players.filter(row => row.team === "a")).toHaveLength(4);
      expect(detail.players.filter(row => row.team === "b")).toHaveLength(3);
      expect(detail.players.every(row => row.team === (row.squadId === home.id ? "a" : "b"))).toBe(true);
      for (const team of ["a", "b"] as const) {
        const players = detail.players.filter(row => row.team === team);
        expect(players.filter(row => row.lineupSlot?.position === "gk")).toHaveLength(1);
        expect(players.find(row => row.lineupSlot?.position === "gk")?.id).toBe(keepers[team === "a" ? 0 : 1]?.id);
        expect(new Set(players.map(row => `${row.lineupSlot?.position}:${row.lineupSlot?.ordinal}`)).size).toBe(players.length);
      }
    }
    const recorded = await harness.db.select().from(events).where(eq(events.matchId, match.id));
    expect(recorded.filter(row => row.kind === "match.locked")).toHaveLength(1);
    expect(recorded.filter(row => row.kind === "lineup.generated")).toHaveLength(1);
    // Cross the threshold down and up through RSVP, not only approval. Recovery
    // regenerates once but retains the original lock history; withdrawal does not.
    const actor = first(match.players.filter(row => row.squadId === home.id && row.userId !== match.hostId), "home RSVP actor");
    const recoveryState = JSON.parse(seedSnapshot) as MockState;
    const recoveryNow = new Date(NOW.getTime() + 5 * 60_000);
    recoveryState.now = recoveryNow;
    recoveryState.currentUserId = actor.userId!;
    // The approving controller remains the original host. Reuse its locked result
    // as a fresh actor view without manufacturing any additional roster rows.
    recoveryState.matches = [details[0]!];
    const actorMock = createMockApi(recoveryState);
    await actorMock.setRsvp(match.id, { rsvp: "out" });
    await setRsvp(harness.db, { matchId: match.id, userId: actor.userId!, requested: "out", now: recoveryNow });
    const droppedMock = await actorMock.getMatch(match.id);
    const droppedServer = await server.get(match.id, actor.userId!);
    for (const detail of [droppedMock, droppedServer]) {
      expect(detail.status).toBe("at_risk");
      expect(detail.lockedAt).toBe(NOW.toISOString());
    }
    expect(droppedMock.lineup.revision).toBe(details[0]!.lineup.revision + 1);
    expect(droppedServer.lineup.revision).toBe(details[0]!.lineup.revision + 1);
    await actorMock.setRsvp(match.id, { rsvp: "in", squadId: home.id });
    await setRsvp(harness.db, { matchId: match.id, userId: actor.userId!, requested: "in", squadId: home.id, now: recoveryNow });
    const recovered = [await actorMock.getMatch(match.id), await server.get(match.id, actor.userId!)];
    expect(assignments(recovered[0]!)).toEqual(assignments(recovered[1]!));
    for (const detail of recovered) {
      expect(detail.status).toBe("locked");
      expect(detail.lockedAt).toBe(NOW.toISOString());
      expect(detail.lineup.revision).toBe(details[0]!.lineup.revision + 2);
    }
    expect(JSON.stringify(state)).toBe(seedSnapshot);
  });

  it("Slice 3: approving a guest keeps the fixed-side provisional formation and benches the guest", async () => {
    const { state, match, home } = squadWorld();
    const guest = { ...first(match.players, "provisional guest template"),
      id: "90000000-0000-4000-8000-000000000032", userId: null,
      source: "web_guest" as const, displayName: "Provisional guest",
      squadId: home.id, isVerified: false, team: null, lineupSlot: null,
      rsvpAt: new Date(NOW.getTime() + 1_000).toISOString() };
    match.players.push(guest);
    match.maxPlayers = 6;
    await seedServer(state, match);
    const mock = createMockApi(state);
    const initial = await mock.generateLineup(match.id, { expectedRevision: 0 });
    await generateLineup(harness.db, { matchId: match.id, hostId: state.currentUserId,
      input: { expectedRevision: 0 }, now: NOW }, null);
    expect(initial.players.find((row) => row.id === guest.id)?.team).toBeNull();
    await mock.approveGuest(match.id, guest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: guest.id,
      hostId: state.currentUserId, now: NOW });
    const actual = await mock.getMatch(match.id);
    const stored = await createMatchService(harness.db).get(match.id, state.currentUserId);
    const assignment = (detail: MatchDetail) => detail.players.map((row) => ({
      id: row.id, side: row.squadId, team: row.team, slot: row.lineupSlot,
    })).sort((a, b) => a.id.localeCompare(b.id));
    expect(assignment(actual)).toEqual(assignment(stored));
    for (const detail of [actual, stored]) {
      expect(detail.lockedAt).toBeNull();
      expect(detail.lineup.revision).toBe(initial.lineup.revision + 1);
      expect(detail.lineup.isStale).toBe(false);
      expect(detail.players.find((row) => row.id === guest.id)).toMatchObject({
        squadId: home.id, isVerified: true, team: null, lineupSlot: null,
      });
      expect(detail.players.filter((row) => row.team === "a")).toHaveLength(3);
      expect(detail.players.filter((row) => row.team === "b")).toHaveLength(3);
      expect(detail.players.filter((row) => row.id !== guest.id)
        .every((row) => row.team === (row.squadId === home.id ? "a" : "b"))).toBe(true);
    }
  });

  it("Slice 3: a claimed pending guest needs approval to play but an active member can rate", async () => {
    const { state, match, home } = squadWorld();
    match.kickoffAt = new Date(NOW.getTime() + 10 * 60_000).toISOString();
    const guest = first(match.players.filter(row => row.userId !== match.hostId && row.squadId === home.id), "claimed guest");
    guest.source = "web_guest";
    guest.isVerified = false;
    expect(guest.checkedInAt).toBeNull();
    const teammate = first(match.players.filter(row => row.userId !== guest.userId && row.squadId === home.id), "guest teammate");
    teammate.checkedInAt = NOW.toISOString();
    await seedServer(state, match);
    const guestState = { ...state, currentUserId: guest.userId! };
    const guestMock = createMockApi(guestState);
    const input = { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 };
    await sameErrorCode(() => guestMock.checkIn(match.id, input),
      () => checkIn(harness.db, { matchId: match.id, userId: guest.userId!, input, now: NOW }), "forbidden");
    const ratingNow = new Date(new Date(match.kickoffAt).getTime() + (match.durationMin + 1) * 60_000);
    await harness.db.update(matches).set({ ratingsRevealAt: new Date(ratingNow.getTime() + 60 * 60_000) }).where(eq(matches.id, match.id));
    const ratingMock = createMockApi({ ...guestState, now: ratingNow,
      matches: [{ ...match, status: "completed" }] });
    expect(await ratingMock.ratePlayer(match.id, teammate.id, { stars: 4 })).toEqual(
      await submitRating(harness.db, { matchId: match.id, playerId: teammate.id, raterId: guest.userId!, input: { stars: 4 }, now: ratingNow }));
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, guest.id)))[0])
      .toMatchObject({ isVerified: false, checkedInAt: null });
    expect(await harness.db.select().from(ratings).where(eq(ratings.matchId, match.id))).toHaveLength(1);
    const hostMock = createMockApi(state);
    const approved = await hostMock.approveGuest(match.id, guest.id);
    await approveGuest(harness.db, { matchId: match.id, playerId: guest.id, hostId: match.hostId, now: NOW });
    const approvedMock = createMockApi({ ...guestState, matches: [approved] });
    const checked = await approvedMock.checkIn(match.id, input);
    await checkIn(harness.db, { matchId: match.id, userId: guest.userId!, input, now: NOW });
    expect(checked.players.find(row => row.id === guest.id)).toMatchObject({ isVerified: true, checkedInAt: NOW.toISOString(), squadId: home.id });
    const eligibleMock = createMockApi({ ...guestState, now: ratingNow, matches: [{ ...checked, status: "completed" }] });
    expect(await eligibleMock.ratePlayer(match.id, teammate.id, { stars: 4 })).toEqual(
      await submitRating(harness.db, { matchId: match.id, playerId: teammate.id, raterId: guest.userId!, input: { stars: 4 }, now: ratingNow }));
  });

  it("Slice 3: rating permits a checked-in teammate but refuses a checked-in opponent", async () => {
    const { state, match, home, away } = squadWorld(true);
    const rater = first(match.players, "rater");
    state.currentUserId = rater.userId!;
    const teammate = first(match.players.filter((row) => row.id !== rater.id && row.squadId === rater.squadId), "teammate");
    const opponent = first(match.players.filter((row) => row.squadId !== rater.squadId), "opponent");
    home.memberIds = home.memberIds.filter((id) => id !== rater.userId);
    if (!away.memberIds.includes(rater.userId!)) away.memberIds.push(rater.userId!);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const input = { stars: 4 } as const;
    await sameErrorCode(
      () => mock.ratePlayer(match.id, opponent.id, input),
      () => submitRating(harness.db, { matchId: match.id, playerId: opponent.id, raterId: state.currentUserId, input, now: NOW }),
      "forbidden",
    );
    expect(await mock.ratePlayer(match.id, teammate.id, input)).toEqual(
      await submitRating(harness.db, { matchId: match.id, playerId: teammate.id, raterId: state.currentUserId, input, now: NOW }),
    );
  });

  it("Slice 3: host transfer never selects the nominated away-side player", async () => {
    const { state, match } = squadWorld();
    const opponent = first(match.players.filter((row) => row.squadId === match.awaySquad?.id), "away nominee");
    await seedServer(state, match);
    const mock = createMockApi(state);
    const result = await mock.transferHost(match.id, { nomineeId: opponent.userId });
    await dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId, nomineeId: opponent.userId, now: NOW });
    const server = await createMatchService(harness.db).get(match.id, state.currentUserId);
    expect(result.hostId).toBe(server.hostId);
    expect(result.hostId).not.toBe(opponent.userId);
  });

  it("Slice 3: host transfer excludes a nominated former home member", async () => {
    const { state, match, home } = squadWorld();
    const former = first(match.players.filter((row) => row.userId !== state.currentUserId && row.squadId === home.id), "former nominee");
    home.memberIds = home.memberIds.filter((id) => id !== former.userId);
    await seedServer(state, match);
    const result = await createMockApi(state).transferHost(match.id, { nomineeId: former.userId });
    await dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId,
      nomineeId: former.userId, now: NOW });
    const stored = await createMatchService(harness.db).get(match.id, state.currentUserId);
    expect(result.hostId).toBe(stored.hostId);
    for (const detail of [result, stored]) {
      expect(detail.hostId).not.toBe(former.userId);
      expect(home.memberIds).toContain(detail.hostId);
      expect(detail.players.find((row) => row.userId === detail.hostId)?.squadId).toBe(home.id);
    }
  });

  it.each([
    ["owner", true], ["manager", true], ["owner", false], ["manager", false],
  ] as const)("Slice 3: home %s initiates transfer with rostered actor=%s, without withdrawing the actor", async (role, rostered) => {
    const { state, match, home } = squadWorld();
    const oldHostId = match.hostId;
    const oldHost = first(match.players.filter(p => p.userId === oldHostId), "current host");
    const actor = first(match.players.filter(p => p.userId !== oldHostId && p.squadId === home.id), "actor");
    const nominee = first(match.players.filter(p => p.userId !== oldHostId && p.userId !== actor.userId && p.squadId === home.id), "nominee");
    state.currentUserId = actor.userId!;
    home.memberRoles = { ...home.memberRoles, [state.currentUserId]: role };
    if (!rostered) match.players = match.players.filter(p => p.id !== actor.id);
    match.roles = [
      { kind: "ball", isRequired: false, claimedBy: { id: oldHostId, displayName: oldHost.displayName } },
      { kind: "cones", isRequired: false, claimedBy: { id: state.currentUserId, displayName: actor.displayName } },
    ];
    await seedServer(state, match);
    await harness.db.insert(matchRoles).values(match.roles.map(r => ({
      matchId: match.id, ...r, claimedBy: r.claimedBy?.id ?? null, claimedAt: NOW,
    })));
    const rowsBefore = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    const result = await createMockApi(state).transferHost(match.id, { nomineeId: nominee.userId });
    const transfer = await dropHostAndTransfer(harness.db, {
      matchId: match.id, hostId: state.currentUserId, nomineeId: nominee.userId, now: NOW,
    });
    const stored = await createMatchService(harness.db).get(match.id, state.currentUserId);
    expect(transfer.hostTransferredTo).toBe(nominee.userId);
    for (const detail of [result, stored]) {
      expect(detail.hostId).toBe(nominee.userId);
      expect(detail.players.find(p => p.id === oldHost.id)).toMatchObject({ rsvp: "out", squadId: home.id });
      expect(detail.roles.find(r => r.kind === "ball")?.claimedBy).toBeNull();
      expect(detail.roles.find(r => r.kind === "cones")?.claimedBy?.id).toBe(state.currentUserId);
      if (rostered) expect(detail.players.find(p => p.id === actor.id)).toMatchObject({ rsvp: actor.rsvp, rsvpAt: actor.rsvpAt, squadId: home.id });
      else expect(detail.players.some(p => p.userId === state.currentUserId)).toBe(false);
    }
    const rowsAfter = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    expect(rowsAfter.filter(p => p.userId !== oldHostId)).toEqual(rowsBefore.filter(p => p.userId !== oldHostId));
    const audit = await harness.db.select().from(events).where(eq(events.matchId, match.id));
    expect(audit.filter(e => e.kind === "rsvp.out")).toEqual([
      expect.objectContaining({ userId: oldHostId, payload: expect.objectContaining({ actorUserId: state.currentUserId, squadId: home.id }) }),
    ]);
    expect(audit.filter(e => e.kind === "role.released")).toEqual([
      expect.objectContaining({ userId: oldHostId, payload: expect.objectContaining({ actorUserId: state.currentUserId, kind: "ball" }) }),
    ]);
    expect(audit.filter(e => e.kind === "match.host_transferred")).toEqual([
      expect.objectContaining({ userId: nominee.userId, payload: {
        fromHostId: oldHostId, toHostId: nominee.userId, trigger: "rsvp_out", actorUserId: state.currentUserId,
      } }),
    ]);
  });

  it.each(["member", "away owner", "away manager", "former home manager", "archived home", "stranger", "ordinary owner"] as const)(
    "Slice 3: %s cannot initiate host transfer or mutate its subjects", async (kind) => {
      const { state, match, home, away } = squadWorld();
      const oldHostId = match.hostId;
      const actor = first(match.players.filter(p => p.userId !== oldHostId && p.squadId === home.id), "actor");
      const nominee = first(match.players.filter(p => p.userId !== oldHostId && p.userId !== actor.userId && p.squadId === home.id), "nominee");
      state.currentUserId = actor.userId!;
      home.memberRoles = { ...home.memberRoles, [state.currentUserId]: "member" };
      if (kind === "away owner" || kind === "away manager") {
        home.memberIds = home.memberIds.filter(id => id !== state.currentUserId);
        if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
        away.memberRoles = { ...away.memberRoles, [state.currentUserId]: kind === "away owner" ? "owner" : "manager" };
      } else if (kind === "former home manager" || kind === "stranger") {
        home.memberIds = home.memberIds.filter(id => id !== state.currentUserId);
        away.memberIds = away.memberIds.filter(id => id !== state.currentUserId);
        home.memberRoles = { ...home.memberRoles, [state.currentUserId]: "manager" };
      } else if (kind === "archived home") {
        home.archivedAt = NOW.toISOString();
        home.memberRoles = { ...home.memberRoles, [state.currentUserId]: "owner" };
      } else if (kind === "ordinary owner") {
        match.awaySquad = null;
        match.opponentResponse = null;
        match.players = match.players.map(p => ({ ...p, squadId: null }));
        home.memberRoles = { ...home.memberRoles, [state.currentUserId]: "owner" };
      }
      if (kind === "stranger") match.players = match.players.filter(p => p.id !== actor.id);
      await seedServer(state, match);
      const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
      expect(before.some(p => p.userId === oldHostId && p.rsvp === "in")).toBe(true);
      const mock = createMockApi(state);
      await sameErrorCode(() => mock.transferHost(match.id, { nomineeId: nominee.userId }),
        () => dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId, nomineeId: nominee.userId, now: NOW }), "forbidden");
      if (kind === "stranger") await expect(mock.getMatch(match.id)).rejects.toMatchObject({ code: "not_found" });
      else expect((await mock.getMatch(match.id)).hostId).toBe(oldHostId);
      expect((await harness.db.select().from(matches).where(eq(matches.id, match.id)))[0]?.hostId).toBe(oldHostId);
      expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(before);
      expect(await harness.db.select().from(events).where(eq(events.matchId, match.id))).toEqual([]);
    });

  it.each(["draft", "cancelled", "at end", "after end", "declined"] as const)(
    "Slice 3: dedicated transfer refuses %s before withdrawing anyone", async (kind) => {
      const { state, match } = squadWorld();
      if (kind === "draft" || kind === "cancelled") match.status = kind;
      else if (kind === "declined") match.opponentResponse = { status: "declined", respondedAt: NOW.toISOString() };
      else {
        match.kickoffAt = new Date(NOW.getTime() - match.durationMin * 60_000 - (kind === "after end" ? 1 : 0)).toISOString();
        match.status = "live"; // Intentionally stale cache: the clock, not cached status, closes writes.
      }
      await seedServer(state, match);
      const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
      await sameErrorCode(() => createMockApi(state).transferHost(match.id, { nomineeId: null }),
        () => dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId, nomineeId: null, now: NOW }),
        kind === "cancelled" ? "match_cancelled" : "rsvp_closed");
      expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(before);
      expect(await harness.db.select().from(events).where(eq(events.matchId, match.id))).toEqual([]);
    });

  it.each([false, true])("Slice 3: current host retains ordinary=%s live transfer", async (ordinary) => {
    const { state, match, home } = squadWorld();
    const oldHostId = match.hostId;
    const nominee = first(match.players.filter(p => p.userId !== oldHostId && p.squadId === home.id), "nominee");
    match.kickoffAt = new Date(NOW.getTime() - 30 * 60_000).toISOString();
    match.status = "live";
    if (ordinary) {
      match.awaySquad = null; match.opponentResponse = null;
      match.players = match.players.map(p => ({ ...p, squadId: null }));
    }
    await seedServer(state, match);
    const result = await createMockApi(state).transferHost(match.id, { nomineeId: nominee.userId });
    await dropHostAndTransfer(harness.db, { matchId: match.id, hostId: oldHostId, nomineeId: nominee.userId, now: NOW });
    const stored = await createMatchService(harness.db).get(match.id, oldHostId);
    expect(result.hostId).toBe(nominee.userId);
    expect(stored.hostId).toBe(nominee.userId);
    expect(result.players.find(p => p.userId === oldHostId)?.rsvp).toBe("out");
    expect(stored.players.find(p => p.userId === oldHostId)?.rsvp).toBe("out");
  });

  it("Slice 3: transfer samples its unsupplied clock after acquiring the match lock", async () => {
    const { state, match } = squadWorld();
    await seedServer(state, match);
    const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    const load = matchRepository.loadMatchForUpdate;
    vi.spyOn(matchRepository, "loadMatchForUpdate").mockImplementationOnce(async (tx, matchId) => {
      const result = await load(tx, matchId);
      vi.setSystemTime(new Date(new Date(match.kickoffAt).getTime() + match.durationMin * 60_000));
      return result;
    });
    await expect(dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId, nomineeId: null }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(before);
    expect(await harness.db.select().from(events).where(eq(events.matchId, match.id))).toEqual([]);
  });

  it("Slice 3: transfer rechecks home controller role rather than trusting a prior capability", async () => {
    const { state, match, home } = squadWorld();
    const actor = first(match.players.filter(p => p.userId !== match.hostId && p.squadId === home.id), "actor");
    home.memberRoles = { ...home.memberRoles, [actor.userId!]: "manager" };
    await seedServer(state, match);
    const detail = await createMatchService(harness.db).get(match.id, actor.userId!);
    expect(detail.viewer.canManageMatch).toBe(true);
    await harness.db.update(squadMembers).set({ role: "member" }).where(and(
      eq(squadMembers.squadId, home.id), eq(squadMembers.userId, actor.userId!),
    ));
    await expect(dropHostAndTransfer(harness.db, { matchId: match.id, hostId: actor.userId!, nomineeId: null, now: NOW }))
      .rejects.toMatchObject({ code: "forbidden" });
    expect((await harness.db.select().from(matches).where(eq(matches.id, match.id)))[0]?.hostId).toBe(match.hostId);
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id)))
      .find(p => p.userId === match.hostId)?.rsvp).toBe("in");
    expect(await harness.db.select().from(events).where(eq(events.matchId, match.id))).toEqual([]);
  });

  it("Slice 3: transfer without a current-host roster row records only that unambiguous home host's withdrawal", async () => {
    const { state, match, home, away } = squadWorld();
    const oldHostId = match.hostId;
    away.memberIds = away.memberIds.filter(id => id !== oldHostId);
    match.players = match.players.filter(p => p.userId !== oldHostId);
    const nominee = first(match.players.filter(p => p.squadId === home.id), "nominee");
    await seedServer(state, match);
    const result = await createMockApi(state).transferHost(match.id, { nomineeId: nominee.userId });
    await dropHostAndTransfer(harness.db, { matchId: match.id, hostId: oldHostId, nomineeId: nominee.userId, now: NOW });
    const stored = await createMatchService(harness.db).get(match.id, oldHostId);
    for (const detail of [result, stored]) {
      expect(detail.hostId).toBe(nominee.userId);
      expect(detail.players.filter(p => p.userId === oldHostId)).toEqual([
        expect.objectContaining({ rsvp: "out", squadId: home.id }),
      ]);
    }
  });

  it("Slice 3: failed transfer audit rolls back host, RSVP, released roles and earlier events", async () => {
    const { state, match } = squadWorld();
    await seedServer(state, match);
    await harness.db.insert(matchRoles).values({ matchId: match.id, kind: "ball", claimedBy: match.hostId, claimedAt: NOW });
    const beforeMatch = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    const beforePlayers = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    const beforeRoles = await harness.db.select().from(matchRoles).where(eq(matchRoles.matchId, match.id));
    expect(beforePlayers.find(p => p.userId === match.hostId)?.rsvp).toBe("in");
    expect(beforeRoles[0]?.claimedBy).toBe(match.hostId);
    const record = matchRepository.recordEvent;
    vi.spyOn(matchRepository, "recordEvent").mockImplementation(async (tx, event) => {
      if (event.kind === "match.host_transferred") throw new Error("transfer audit unavailable");
      return record(tx, event);
    });
    await expect(dropHostAndTransfer(harness.db, { matchId: match.id, hostId: match.hostId, nomineeId: null, now: NOW }))
      .rejects.toThrow("transfer audit unavailable");
    expect(await harness.db.select().from(matches).where(eq(matches.id, match.id))).toEqual(beforeMatch);
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id))).toEqual(beforePlayers);
    expect(await harness.db.select().from(matchRoles).where(eq(matchRoles.matchId, match.id))).toEqual(beforeRoles);
    expect(await harness.db.select().from(events).where(eq(events.matchId, match.id))).toEqual([]);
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
    match.players = match.players.filter((row) => row.userId !== null).slice(0, 4).map((row, index) => ({
      ...row, squadId: index < 2 ? home.id : away.id,
      rsvp: "in" as const, isVerified: true, team: null, lineupSlot: null,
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

  it("Slice 2: before kickoff a suspended opponent degrades the list row but closes direct access", async () => {
    // Both implementations must observe the same pre-kickoff instant. The mock
    // uses state.now; the server samples Date. After kickoff an unanswered match
    // intentionally preserves redacted home history (covered by settings tests).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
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

  it("CV-187 slice 1: first score report and stale-revision refusal agree", async () => {
    const { state, match } = squadWorld(true);
    await seedServer(state, match);
    const mock = createMockApi(state);
    const input = { kind: "score", expectedRevision: 0, homeScore: 2, awayScore: 1 } as const;

    const mockDetail = await mock.reportMatchResult(match.id, input);
    await reportMatchResult(harness.db, {
      matchId: match.id,
      actorId: state.currentUserId,
      input,
      now: NOW,
    });
    const serverDetail = await createMatchService(harness.db).get(match.id, state.currentUserId);
    expect(serverDetail.result).toEqual(mockDetail.result);
    expect(serverDetail.viewer.canReportResult).toBe(mockDetail.viewer.canReportResult);

    const stale = { kind: "outcome", expectedRevision: 0, outcome: "away_win" } as const;
    expect(await captureError(() => mock.reportMatchResult(match.id, stale))).toEqual(
      await captureError(() => reportMatchResult(harness.db, {
        matchId: match.id,
        actorId: state.currentUserId,
        input: stale,
        now: NOW,
      })),
    );
  });

  it("CV-187 slice 2: correction, dispute, and withdrawal stay in mock/server parity", async () => {
    const { state, match, away } = squadWorld(true);
    if (!away.memberIds.includes(state.currentUserId)) away.memberIds.push(state.currentUserId);
    away.memberRoles = { ...away.memberRoles, [state.currentUserId]: "manager" };
    await seedServer(state, match);
    const mock = createMockApi(state);
    const server = createMatchService(harness.db);

    const first = { kind: "outcome", expectedRevision: 0, outcome: "home_win" } as const;
    await mock.reportMatchResult(match.id, first);
    await reportMatchResult(harness.db, { matchId: match.id, actorId: state.currentUserId, input: first, now: NOW }, null);

    let mockDetail = await mock.disputeMatchResult(match.id, { expectedRevision: 1 });
    await disputeMatchResult(harness.db, { matchId: match.id, actorId: state.currentUserId,
      input: { expectedRevision: 1 }, now: NOW }, null);
    let serverDetail = await server.get(match.id, state.currentUserId);
    expect(serverDetail.result).toEqual(mockDetail.result);
    expect(serverDetail.viewer).toMatchObject({
      canCorrectResult: mockDetail.viewer.canCorrectResult,
      canDisputeResult: mockDetail.viewer.canDisputeResult,
      canWithdrawResultDispute: mockDetail.viewer.canWithdrawResultDispute,
    });

    const correction = { kind: "score", expectedRevision: 2, homeScore: 1, awayScore: 1 } as const;
    mockDetail = await mock.reportMatchResult(match.id, correction);
    await reportMatchResult(harness.db, { matchId: match.id, actorId: state.currentUserId,
      input: correction, now: NOW }, null);
    serverDetail = await server.get(match.id, state.currentUserId);
    expect(serverDetail.result).toEqual(mockDetail.result);
    expect(serverDetail.result).toMatchObject({ status: "disputed", revision: 3, outcome: "draw" });

    mockDetail = await mock.withdrawMatchResultDispute(match.id, { expectedRevision: 3 });
    await withdrawMatchResultDispute(harness.db, { matchId: match.id, actorId: state.currentUserId,
      input: { expectedRevision: 3 }, now: NOW }, null);
    serverDetail = await server.get(match.id, state.currentUserId);
    expect(serverDetail.result).toEqual(mockDetail.result);
    expect(serverDetail.viewer).toMatchObject({
      canDisputeResult: true, canWithdrawResultDispute: false,
    });
  });
});
