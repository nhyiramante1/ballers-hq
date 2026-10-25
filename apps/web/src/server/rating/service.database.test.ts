import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  events,
  matchPlayers,
  matches,
  matchMvpVotes,
  matchMvpAwards,
  profiles,
  ratingHistory,
  ratings,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import { computePlayerRating } from "@campus-ball/shared/rating";

import { ApiError } from "../errors";
import { createMatchService } from "../match/service";
import { blockUser } from "../moderation/service";
import * as ratingInteraction from "../moderation/service";
import { createPlayerService } from "../player/service";
import { scheduleRatingReveal } from "../qstash/service";
import {
  revealRatings,
  scheduledRatingRevealAt,
  submitRating,
} from "./service";
import { notifyRatingPrompt } from "../push/rating-prompts";
import { scheduleRatingReminder } from "../qstash/service";
import type { ApnsSender, PushNotification } from "../push/apns";
import { pushTokens } from "@campus-ball/db";
import { adjudicateNoShows, vouchAttendance } from "../match/attendance";
import { addPlayer } from "../match/add-player";
import { recordRatingScreenSeen } from './screen-seen';

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-16T16:00:00.000Z");
afterEach(() => vi.useRealTimers());

describe("rating write and reveal against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    vi.unstubAllEnvs();
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  function inserted<T>(rows: T[], label: string): T {
    const [row] = rows;
    if (!row) throw new Error(`Failed to seed ${label}`);
    return row;
  }

  async function seedUser(name: string) {
    const user = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "user");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: crypto.randomUUID(),
      providerId: "google",
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seedWorld(revealAt = new Date(NOW.getTime() + 60 * 60_000)) {
    const rater = await seedUser("Rater");
    const secondRater = await seedUser("Second");
    const thirdRater = await seedUser("Third");
    const ratee = await seedUser("Ratee");
    const squad = inserted(await harness.db.insert(squads).values({
      name: "Ratings FC",
      normalizedHandle: `ratings-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: rater.id,
    }).returning(), "squad");
    await harness.db.insert(squadMembers).values(
      [rater.id, secondRater.id, thirdRater.id, ratee.id]
        .map((userId) => ({ squadId: squad.id, userId })),
    );
    const venue = inserted(await harness.db.insert(venues).values({
      name: "Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning(), "venue");
    const match = inserted(await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad.id,
      hostId: rater.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 90,
      minPlayers: 2,
      status: "completed",
      lockedAt: new Date(KICKOFF.getTime() - 60 * 60_000),
      ratingsRevealAt: revealAt,
    }).returning(), "match");
    const playerRows = await harness.db.insert(matchPlayers).values([
      { matchId: match.id, userId: rater.id, rsvp: "in", checkedInAt: KICKOFF },
      { matchId: match.id, userId: secondRater.id, rsvp: "in", checkedInAt: KICKOFF },
      { matchId: match.id, userId: thirdRater.id, rsvp: "in", checkedInAt: KICKOFF },
      { matchId: match.id, userId: ratee.id, rsvp: "in", checkedInAt: KICKOFF },
    ].map(player => ({ ...player, rsvp: 'in' as const, createdAt: KICKOFF }))).returning();
    const raterPlayer = playerRows.find((row) => row.userId === rater.id);
    const secondPlayer = playerRows.find((row) => row.userId === secondRater.id);
    const thirdPlayer = playerRows.find((row) => row.userId === thirdRater.id);
    const rateePlayer = playerRows.find((row) => row.userId === ratee.id);
    if (!raterPlayer || !secondPlayer || !thirdPlayer || !rateePlayer) {
      throw new Error("Failed to seed roster");
    }
    return {
      match,
      squad,
      rater,
      secondRater,
      thirdRater,
      ratee,
      raterPlayer,
      secondPlayer,
      thirdPlayer,
      rateePlayer,
    };
  }

  async function closeAttendance(world: Awaited<ReturnType<typeof seedWorld>>) {
    await harness.db.update(matchPlayers).set({ attendance: "present" })
      .where(eq(matchPlayers.matchId, world.match.id));
    await harness.db.insert(events).values({ matchId: world.match.id, kind: "attendance.close.adjudicated" });
  }

  async function lateRevealWorld(kind: 'add' | 'vouch' = 'add') {
    const f = await seedWorld();
    const first = NOW;
    const addedAt = new Date(NOW.getTime() + 1000);
    const later = new Date(NOW.getTime() + 2000);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(first);
    for (const user of [f.rater, f.secondRater, f.thirdRater, f.ratee]) {
      await submitRating(harness.db, { matchId: f.match.id, raterId: user.id,
        playerId: user.id === f.ratee.id ? f.raterPlayer.id : f.rateePlayer.id, input: { stars: 4 }, now: first });
    }
    const newcomer = await seedUser('Newcomer');
    await harness.db.insert(squadMembers).values({ squadId: f.squad.id, userId: newcomer.id });
    vi.setSystemTime(addedAt);
    if (kind === 'add') {
      await addPlayer(harness.db, { matchId: f.match.id, userId: newcomer.id, hostId: f.rater.id, now: addedAt });
      await harness.db.update(matchPlayers).set({ createdAt: addedAt }).where(eq(matchPlayers.userId, newcomer.id));
    } else {
      const [row] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, userId: newcomer.id,
        createdAt: KICKOFF, attendance: 'unknown', rsvp: 'in', isVerified: true }).returning();
      if (!row) throw new Error('Missing newcomer');
      await vouchAttendance(harness.db, { matchId: f.match.id, playerId: row.id, reporterId: f.rater.id,
        arrivedAt: KICKOFF, now: addedAt });
    }
    await closeAttendance(f);
    vi.setSystemTime(later);
    await submitRating(harness.db, { matchId: f.match.id, raterId: newcomer.id,
      playerId: f.raterPlayer.id, input: { stars: 4 }, now: later });
    const service = createMatchService(harness.db);
    const early = () => revealRatings(harness.db, { matchId: f.match.id, now: later, onlyIfEveryoneRated: true });
    const open = async (userId: string) => {
      const detail = await service.get(f.match.id, userId);
      await recordRatingScreenSeen(harness.db, detail, userId, later);
    };
    return { ...f, newcomer, later, service, early, open };
  }

  it.each(['add', 'vouch'] as const)('#385 holds early reveal for a late %s until every existing rater opens it', async kind => {
    const f = await lateRevealWorld(kind);
    expect((await f.service.get(f.match.id, f.rater.id)).ratingsRevealedAt).toBeNull();
    expect(await f.early()).toMatchObject({ status: 'skipped' });
    for (const user of [f.rater, f.secondRater, f.thirdRater]) {
      await f.open(user.id);
      expect(await f.early()).toMatchObject({ status: 'skipped' });
    }
    await f.open(f.ratee.id);
    expect(await f.early()).toMatchObject({ status: 'revealed' });
  });

  it('#385 rating the new player counts, while ordinary match reads and stale receipts do not', async () => {
    const f = await lateRevealWorld();
    const detail = await f.service.get(f.match.id, f.rater.id);
    await recordRatingScreenSeen(harness.db, detail, f.rater.id, new Date(NOW.getTime() - 1));
    expect(await f.early()).toMatchObject({ status: 'skipped' });
    const target = detail.players.find(player => player.userId === f.newcomer.id);
    if (!target) throw new Error('Missing newly offered player');
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.rater.id, playerId: target.id,
      input: { stars: 4 }, now: f.later });
    for (const user of [f.secondRater, f.thirdRater]) await f.open(user.id);
    expect(await f.early()).toMatchObject({ status: 'skipped' });
    await f.open(f.ratee.id);
    expect(await f.early()).toMatchObject({ status: 'revealed' });
  });

  it('#385 scheduled reveal ignores unseen late candidates', async () => {
    const f = await lateRevealWorld();
    expect(await f.early()).toMatchObject({ status: 'skipped' });
    expect(await revealRatings(harness.db, { matchId: f.match.id,
      now: new Date(NOW.getTime() + 2 * 60 * 60_000) })).toMatchObject({ status: 'revealed' });
  });

  it('#385 editing an old rating cannot reset the first-submission boundary', async () => {
    const f = await lateRevealWorld();
    for (const user of [f.secondRater, f.thirdRater, f.ratee]) await f.open(user.id);
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.rater.id,
      playerId: f.rateePlayer.id, input: { stars: 3 }, now: f.later });
    expect(await f.early()).toMatchObject({ status: 'skipped' });
    await f.open(f.rater.id);
    expect(await f.early()).toMatchObject({ status: 'revealed' });
  });

  it('#385 records only offered candidates for an active viewer in an open window', async () => {
    const f = await lateRevealWorld();
    const detail = await f.service.get(f.match.id, f.rater.id);
    await recordRatingScreenSeen(harness.db, { ...detail, viewer: { ...detail.viewer, canRate: false } }, f.rater.id, f.later);
    const outsider = await seedUser('Outsider');
    await recordRatingScreenSeen(harness.db, detail, outsider.id, f.later);
    const receipts = () => harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'rating.screen.seen')));
    expect(await receipts()).toEqual([]);
    await recordRatingScreenSeen(harness.db, detail, f.rater.id, f.later);
    expect((await receipts())[0]?.payload).toEqual({ candidateUserIds: [...new Set(detail.players.flatMap(player =>
      player.showAsRatingCandidateToViewer === true && player.userId ? [player.userId] : []))] });
    await harness.db.delete(events).where(eq(events.kind, 'rating.screen.seen'));
    await recordRatingScreenSeen(harness.db, detail, f.rater.id, new Date(NOW.getTime() + 2 * 60 * 60_000));
    expect(await receipts()).toEqual([]);
  });

  it('counts only new unrated players after this viewer submitted, on detail and Home summaries', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW.getTime() + 3000));
    const world = await seedWorld();
    await harness.db.update(matchPlayers).set({ createdAt: KICKOFF }).where(eq(matchPlayers.matchId, world.match.id));
    await submitRating(harness.db, { matchId: world.match.id, raterId: world.rater.id, playerId: world.rateePlayer.id, input: { stars: 4 }, now: NOW });
    const service = createMatchService(harness.db);
    // Second and Third were present already. Skipping them must not manufacture a new-player notice.
    expect((await service.get(world.match.id, world.rater.id)).viewer.newPlayersToRate).toBe(0);
    const newcomer = await seedUser('Newcomer');
    await harness.db.insert(squadMembers).values({ squadId: world.squad.id, userId: newcomer.id });
    await addPlayer(harness.db, { matchId: world.match.id, hostId: world.rater.id, userId: newcomer.id, name: 'Newcomer', now: new Date(NOW.getTime() + 1000) });
    await harness.db.update(matchPlayers).set({ createdAt: new Date(NOW.getTime() + 1000) })
      .where(and(eq(matchPlayers.matchId, world.match.id), eq(matchPlayers.userId, newcomer.id)));
    expect((await service.get(world.match.id, world.rater.id)).viewer.newPlayersToRate).toBe(1);
    expect((await service.list(world.rater.id)).find(m => m.id === world.match.id)?.viewer.newPlayersToRate).toBe(1);
    // Another viewer who has never submitted does not inherit this viewer's notice.
    expect((await service.get(world.match.id, world.secondRater.id)).viewer.newPlayersToRate).toBe(0);
    const [newRow] = await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, world.match.id), eq(matchPlayers.userId, newcomer.id)));
    await submitRating(harness.db, { matchId: world.match.id, raterId: world.rater.id, playerId: newRow!.id, input: { stars: 4 }, now: new Date(NOW.getTime() + 4000) });
    expect((await service.get(world.match.id, world.rater.id)).viewer.newPlayersToRate).toBe(0);
  });

  it('counts a pre-existing row newly vouched present, and advances the last-submission time on edits', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW.getTime() + 3000));
    const world = await seedWorld();
    await harness.db.update(matchPlayers).set({ createdAt: KICKOFF }).where(eq(matchPlayers.matchId, world.match.id));
    await harness.db.update(matchPlayers).set({ checkedInAt: null, attendance: 'unknown' }).where(eq(matchPlayers.id, world.thirdPlayer.id));
    await submitRating(harness.db, { matchId: world.match.id, raterId: world.rater.id, playerId: world.rateePlayer.id, input: { stars: 4 }, now: NOW });
    await vouchAttendance(harness.db, { matchId: world.match.id, reporterId: world.rater.id, playerId: world.thirdPlayer.id, now: new Date(NOW.getTime() + 1000) });
    const service = createMatchService(harness.db);
    expect((await service.get(world.match.id, world.rater.id)).viewer.newPlayersToRate).toBe(1);
    // Editing an existing rating is a new submission, not the row's original created_at.
    await submitRating(harness.db, { matchId: world.match.id, raterId: world.rater.id, playerId: world.rateePlayer.id, input: { stars: 4.5 }, now: new Date(NOW.getTime() + 2000) });
    expect((await service.get(world.match.id, world.rater.id)).viewer.newPlayersToRate).toBe(0);
  });

  it("lets three non-playing squad members count at full weight without creating roster rows", async () => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    const spectators = await Promise.all([seedUser("FanOne"), seedUser("FanTwo"), seedUser("FanThree")]);
    await harness.db.insert(squadMembers).values(spectators.map(user => ({ squadId: world.squad.id, userId: user.id })));
    const service = createMatchService(harness.db);
    const before = await service.get(world.match.id, spectators[0]!.id);
    expect(before.viewer).toMatchObject({ canRate: true, hasRatingCandidates: true, canVoteMvp: false, ratingsReceivedCount: null });
    expect(before.ratingReceived).toBeNull();
    expect((await service.list(spectators[0]!.id)).find(match => match.id === world.match.id)?.viewer.canRate).toBe(true);
    for (const spectator of spectators) {
      await submitRating(harness.db, { matchId: world.match.id, playerId: world.rateePlayer.id,
        raterId: spectator.id, input: { stars: 5 }, now: NOW });
    }
    await revealRatings(harness.db, { matchId: world.match.id, now: new Date(Date.now() + 2 * 60 * 60_000) });
    const [history] = await harness.db.select().from(ratingHistory).where(eq(ratingHistory.userId, world.ratee.id));
    expect(history).toMatchObject({ raterCount: 3, matchScore: 99 });
    expect(history!.after).toBeCloseTo(computePlayerRating([{ score: 99, raterCount: 3 }]), 8);
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, world.match.id))).toHaveLength(4);
  });

  it.each(["removed", "suspended", "outsider"])("denies a %s rater in reads and writes", async (condition) => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    const user = condition === "outsider" ? await seedUser("Outside") : world.rater;
    if (condition === "removed") await harness.db.delete(squadMembers).where(eq(squadMembers.userId, user.id));
    if (condition === "suspended") await harness.db.update(profiles).set({ suspendedAt: NOW }).where(eq(profiles.userId, user.id));
    await expect(submitRating(harness.db, { matchId: world.match.id, playerId: world.rateePlayer.id,
      raterId: user.id, input: { stars: 4 }, now: NOW })).rejects.toMatchObject({ code: "forbidden" });
    if (condition !== "outsider") {
      const read = createMatchService(harness.db).get(world.match.id, user.id);
      try { expect((await read).viewer.canRate).toBe(false); }
      catch (error) { expect(error).toMatchObject({ code: expect.stringMatching(/forbidden|not_found/) }); }
    }
  });

  it("waits for non-playing members before early reveal but never pushes them to rate", async () => {
    const world = await seedWorld();
    const spectator = await seedUser("Watching");
    await harness.db.insert(squadMembers).values({ squadId: world.squad.id, userId: spectator.id });
    await closeAttendance(world);
    const pushes = await notifyRatingPrompt(harness.db, null, world.match.id, "rate_now", NOW);
    expect(pushes.claimed).toBe(4);
    const claims = await harness.db.select().from(events).where(eq(events.kind, "notification.rate_now.delivery"));
    expect(claims.some(event => event.userId === spectator.id)).toBe(false);
    for (const raterId of [world.rater.id, world.secondRater.id, world.thirdRater.id, world.ratee.id]) {
      await submitRating(harness.db, { matchId: world.match.id, playerId: raterId === world.ratee.id
        ? world.raterPlayer.id : world.rateePlayer.id, raterId, input: { stars: 4 }, now: NOW });
    }
    expect((await harness.db.select().from(matches))[0]!.ratingsRevealedAt).toBeNull();
    await submitRating(harness.db, { matchId: world.match.id, playerId: world.rateePlayer.id,
      raterId: spectator.id, input: { stars: 4 }, now: NOW });
    expect((await harness.db.select().from(matches))[0]!.ratingsRevealedAt).toEqual(NOW);
  });

  it("excludes legacy self ratings and self MVP votes from privacy thresholds and settlement", async () => {
    const world = await seedWorld(new Date(NOW.getTime() - 60_000));
    await harness.db.insert(ratings).values([world.rater.id, world.secondRater.id, world.ratee.id].map(raterId => ({
      matchId: world.match.id, raterId, rateeId: world.ratee.id, overall: 99,
    })));
    await harness.db.insert(matchMvpVotes).values([world.rater.id, world.secondRater.id, world.ratee.id].map(voterId => ({
      matchId: world.match.id, voterId, candidateMatchPlayerId: world.rateePlayer.id,
    })));
    await revealRatings(harness.db, { matchId: world.match.id, now: NOW });
    const [history] = await harness.db.select().from(ratingHistory);
    expect(history).toMatchObject({ raterCount: 2, after: 80 });
    const detail = await createMatchService(harness.db).get(world.match.id, world.ratee.id);
    expect(detail.ratingReceived).toEqual({ status: "not_enough" });
    expect(detail.viewer.hasRatedTeammates).toBe(false);
    expect(detail.viewer.hasVotedMvp).toBe(false);
    expect(await harness.db.select().from(matchMvpAwards)).toEqual([]);
  });

  it("attendance adjudication actually triggers a once-per-player rate-now claim", async () => {
    const f = await seedWorld();
    await harness.db.update(matches).set({ lockedAt: null }).where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ attendance: "present" }).where(eq(matchPlayers.matchId, f.match.id));
    await adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW });
    await adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW });
    const claims = await harness.db.select().from(events).where(and(
      eq(events.matchId, f.match.id), eq(events.kind, "notification.rate_now.delivery"),
    ));
    expect(claims).toHaveLength(4);
    expect(new Set(claims.map((row) => row.userId)).size).toBe(4);
  });

  it("reveals only after close and every played account has submitted; scheduled reveal then no-ops", async () => {
    const f = await seedWorld();
    const submit = (raterId: string, playerId: string) => submitRating(harness.db, {
      matchId: f.match.id, raterId, playerId, input: { stars: 4 }, now: NOW,
    });
    await harness.db.update(matchPlayers).set({ attendance: "present" })
      .where(eq(matchPlayers.matchId, f.match.id));
    await submit(f.rater.id, f.rateePlayer.id);
    await submit(f.secondRater.id, f.rateePlayer.id);
    await submit(f.thirdRater.id, f.rateePlayer.id);
    await submit(f.ratee.id, f.raterPlayer.id);
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.ratingsRevealedAt).toBeNull();
    await closeAttendance(f);
    // Final edit is still a submission, and does not require every pair to have rated.
    await submit(f.ratee.id, f.raterPlayer.id);
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.ratingsRevealedAt).toEqual(NOW);
    await expect(revealRatings(harness.db, { matchId: f.match.id, now: new Date(NOW.getTime() + 25 * 60 * 60_000) }))
      .resolves.toEqual({ status: "already_revealed", updatedPlayers: 0 });
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, "ratings.revealed"))))
      .toHaveLength(1);
  });

  it("keeps the window open for an unrated played account; excludes absent, suspended and accountless players", async () => {
    const f = await seedWorld();
    await closeAttendance(f);
    await harness.db.update(matchPlayers).set({ attendance: "late" }).where(eq(matchPlayers.id, f.rateePlayer.id));
    await harness.db.update(profiles).set({ suspendedAt: NOW }).where(eq(profiles.userId, f.thirdRater.id));
    await harness.db.delete(accounts).where(eq(accounts.userId, f.secondRater.id));
    await harness.db.insert(matchPlayers).values({ matchId: f.match.id, guestName: "Guest", source: "host_added", rsvp: "in", attendance: "present" });
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.rater.id, playerId: f.rateePlayer.id, input: { stars: 4 }, now: NOW });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.ratingsRevealedAt).toBeNull();
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.ratee.id, playerId: f.raterPlayer.id, input: { stars: 4 }, now: NOW });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.ratingsRevealedAt).toEqual(NOW);
  });

  it("returns only a received count while open, on both home and away reads, and removes it after reveal", async () => {
    const revealAt = new Date(Date.now() + 60 * 60_000);
    const f = await seedWorld(revealAt);
    await configureSquadMatch(f, true);
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.rater.id, playerId: f.rateePlayer.id, input: { stars: 4 }, now: NOW });
    const service = createMatchService(harness.db);
    expect((await service.getBySlug(f.match.slug, f.rater.id)).viewer.ratingsReceivedCount).toBe(0);
    expect((await service.getBySlug(f.match.slug, f.ratee.id)).viewer.ratingsReceivedCount).toBe(1);
    await revealRatings(harness.db, { matchId: f.match.id, now: revealAt });
    expect((await service.getBySlug(f.match.slug, f.ratee.id)).viewer.ratingsReceivedCount).toBeNull();
  });

  it("claims each rate prompt once, skipping raters and Results opt-outs; reminder is silent after reveal", async () => {
    const f = await seedWorld(new Date(NOW.getTime() + 3 * 60 * 60_000));
    await closeAttendance(f);
    await harness.db.update(profiles).set({ resultsNotificationsEnabled: false }).where(eq(profiles.userId, f.thirdRater.id));
    await harness.db.insert(pushTokens).values([f.rater, f.secondRater, f.thirdRater, f.ratee].map((u) => ({ userId: u.id, token: u.id, platform: "ios" as const })));
    await submitRating(harness.db, { matchId: f.match.id, raterId: f.rater.id, playerId: f.rateePlayer.id, input: { stars: 4 }, now: NOW });
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender: ApnsSender = async (tokens, notification) => { calls.push({ tokens, notification }); return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const })); };
    for (const kind of ["rate_now", "rate_reminder"] as const) {
      await expect(notifyRatingPrompt(harness.db, sender, f.match.id, kind, NOW)).resolves.toEqual({ claimed: 2 });
      await expect(notifyRatingPrompt(harness.db, sender, f.match.id, kind, NOW)).resolves.toEqual({ claimed: 0 });
    }
    expect(calls).toHaveLength(4);
    expect(new Set(calls.flatMap((call) => call.tokens))).toEqual(new Set([f.secondRater.id, f.ratee.id]));
    expect(calls[0]?.notification.url).toBe(`/rate/${f.match.id}`);
    expect(calls[2]?.notification.body).toContain("Your teammates are waiting on yours.");
    await revealRatings(harness.db, { matchId: f.match.id, now: new Date(NOW.getTime() + 4 * 60 * 60_000) });
    await expect(notifyRatingPrompt(harness.db, sender, f.match.id, "rate_reminder", NOW)).resolves.toEqual({ claimed: 0 });
  });

  it("schedules the four-hour reminder exactly once and skips past deadlines and revealed matches", async () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "https://ball.example");
    const f = await seedWorld(new Date(NOW.getTime() + 10 * 60 * 60_000));
    const publish = vi.fn().mockResolvedValue("reminder-message");
    await expect(scheduleRatingReminder(harness.db, { publish }, f.match.id, NOW)).resolves.toBe("scheduled");
    await expect(scheduleRatingReminder(harness.db, { publish }, f.match.id, NOW)).resolves.toBe("already_scheduled");
    expect(publish).toHaveBeenCalledExactlyOnceWith({ destination: "https://ball.example/api/webhooks/qstash/rating-reminder",
      body: JSON.stringify({ matchId: f.match.id }), notBefore: new Date(NOW.getTime() + 6 * 60 * 60_000), deduplicationId: `${f.match.id}_rating_reminder` });
    await harness.db.update(matches).set({ ratingsRevealedAt: NOW }).where(eq(matches.id, f.match.id));
    await expect(scheduleRatingReminder(harness.db, { publish }, f.match.id, NOW)).resolves.toBe("skipped");
    const past = await seedWorld(new Date(NOW.getTime() + 3 * 60 * 60_000));
    await expect(scheduleRatingReminder(harness.db, { publish }, past.match.id, NOW)).resolves.toBe("skipped");
    expect(publish).toHaveBeenCalledTimes(1);
  });

  async function configureSquadMatch(
    world: Awaited<ReturnType<typeof seedWorld>>,
    rateeAllowsCrossSquadRatings = false,
  ) {
    const away = inserted(await harness.db.insert(squads).values({
      name: "Rating Visitors",
      normalizedHandle: `rating-visitors-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: world.ratee.id,
    }).returning(), "away squad");
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: NOW,
    }).where(eq(matches.id, world.match.id));
    await harness.db.update(matchPlayers).set({ squadId: world.squad.id }).where(and(
      eq(matchPlayers.matchId, world.match.id),
      eq(matchPlayers.userId, world.rater.id),
    ));
    await harness.db.update(matchPlayers).set({ squadId: world.squad.id }).where(and(
      eq(matchPlayers.matchId, world.match.id),
      eq(matchPlayers.userId, world.secondRater.id),
    ));
    await harness.db.update(matchPlayers).set({ squadId: world.squad.id }).where(and(
      eq(matchPlayers.matchId, world.match.id),
      eq(matchPlayers.userId, world.thirdRater.id),
    ));
    await harness.db.update(matchPlayers).set({ squadId: away.id }).where(
      eq(matchPlayers.id, world.rateePlayer.id),
    );
    await harness.db.update(profiles).set({ allowCrossSquadRatings: rateeAllowsCrossSquadRatings })
      .where(eq(profiles.userId, world.ratee.id));
    return away;
  }

  it("stores the reveal deadline when the match is created", async () => {
    vi.stubEnv("QSTASH_TOKEN", "");
    const host = await seedUser("Host");
    const squad = inserted(await harness.db.insert(squads).values({
      name: LEGACY_SQUAD_NAME,
      normalizedHandle: LEGACY_SQUAD_HANDLE,
      createdBy: host.id,
    }).returning(), "squad");
    await harness.db.insert(squadMembers).values({ squadId: squad.id, userId: host.id });
    const venue = inserted(await harness.db.insert(venues).values({
      name: "Creation Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning(), "venue");
    const kickoffAt = new Date(Date.now() + 2 * 60 * 60_000);

    const created = await createMatchService(harness.db).create({
      squadId: squad.id,
      venueId: venue.id,
      kickoffAt: kickoffAt.toISOString(),
      durationMin: 90,
      minPlayers: 2,
      maxPlayers: null,
      teamMode: "none",
      requiredRoles: [],
      notes: null,
    }, host.id);
    const [storedMatch] = await harness.db.select().from(matches)
      .where(eq(matches.id, created.id));

    expect(created.durationMin).toBe(180);
    expect(storedMatch?.ratingsRevealAt).toEqual(scheduledRatingRevealAt(kickoffAt, 180));
  });

  it("stores and corrects one pair through the unique index", async () => {
    const world = await seedWorld();
    await submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4.3 },
      now: NOW,
    });
    await submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 5 },
      now: NOW,
    });

    const stored = await harness.db.select().from(ratings);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.overall).toBe(99);
    expect(stored[0]?.revealedAt).toBeNull();
  });

  it("refuses self-rating and absent ratees, but lets non-playing members rate", async () => {
    const world = await seedWorld();
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.raterPlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    await harness.db.update(matchPlayers).set({ checkedInAt: null }).where(
      eq(matchPlayers.id, world.rateePlayer.id),
    );
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    await harness.db.update(matchPlayers).set({ checkedInAt: null }).where(
      eq(matchPlayers.id, world.raterPlayer.id),
    );
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.secondPlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.secondPlayer.id });
  });

  it("lets vouched-present players rate and be rated without check-in timestamps", async () => {
    const world = await seedWorld();
    await harness.db.update(matchPlayers).set({ checkedInAt: null, attendance: "present" })
      .where(eq(matchPlayers.id, world.raterPlayer.id));
    await harness.db.update(matchPlayers).set({ checkedInAt: null, attendance: "present" })
      .where(eq(matchPlayers.id, world.rateePlayer.id));

    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.rateePlayer.id });
  });

  it("uses persisted match side for squad ratings rather than current membership", async () => {
    const world = await seedWorld();
    await configureSquadMatch(world);

    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    // The rater's choice is irrelevant; only the receiving person's opt-in can open the edge.
    await harness.db.update(profiles).set({ allowCrossSquadRatings: true })
      .where(eq(profiles.userId, world.rater.id));
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    await harness.db.update(profiles).set({ allowCrossSquadRatings: true })
      .where(eq(profiles.userId, world.ratee.id));
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.rateePlayer.id });

    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, world.squad.id),
      eq(squadMembers.userId, world.secondRater.id),
    ));
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.secondPlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.secondPlayer.id });
  });

  it("keeps an accepted opponent rating after opt-out but refuses a correction", async () => {
    const world = await seedWorld();
    await configureSquadMatch(world, true);
    await submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    });

    await createPlayerService(harness.db).update(world.ratee.id, {
      allowCrossSquadRatings: false,
    });
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 5 },
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    const stored = await harness.db.select().from(ratings);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.overall).toBe(87);
  });

  it.each(["rater", "ratee"] as const)("review witness: database refuses a missing %s profile", async (participant) => {
    const world = await seedWorld();
    await configureSquadMatch(world, true);
    const missingId = participant === "rater" ? world.rater.id : world.ratee.id;
    await harness.db.delete(profiles).where(eq(profiles.userId, missingId));
    await expect(submitRating(harness.db, {
      matchId: world.match.id, playerId: world.rateePlayer.id,
      raterId: world.rater.id, input: { stars: 4 }, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
    expect(await harness.db.select().from(ratings)).toEqual([]);
  });

  it.each([30_000, 60_000])("review witness: evaluates the post-lock clock at +%s ms", async (offset) => {
    const deadline = new Date(NOW.getTime() + 60_000);
    const world = await seedWorld(deadline);
    await configureSquadMatch(world, true);
    const realLock = ratingInteraction.lockRatingInteraction;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const lockProbe = vi.spyOn(ratingInteraction, "lockRatingInteraction")
      .mockImplementation(async (...args) => {
        const rows = await realLock(...args);
        // A deterministic clock transition after the actual SQL lock, not a claim of a
        // two-session PGlite race. All application reads/writes and migrations are real.
        vi.setSystemTime(new Date(NOW.getTime() + offset));
        return rows;
      });
    try {
      const attempt = submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId: world.rater.id,
        input: { stars: 4 },
      });
      if (offset < 60_000) {
        await expect(attempt).resolves.toMatchObject({ playerId: world.rateePlayer.id });
        expect(await harness.db.select().from(ratings)).toHaveLength(1);
      } else {
        await expect.soft(attempt).rejects.toMatchObject({ code: "rsvp_closed" });
        expect.soft(await harness.db.select().from(ratings)).toEqual([]);
        expect.soft(await harness.db.select().from(events).where(and(
          eq(events.matchId, world.match.id), eq(events.kind, "rating.submitted"),
        ))).toEqual([]);
      }
    } finally {
      lockProbe.mockRestore();
      vi.useRealTimers();
    }
  });

  it("refuses a correction whose participant locks complete at the exact deadline", async () => {
    const deadline = new Date(NOW.getTime() + 60_000);
    const world = await seedWorld(deadline);
    await configureSquadMatch(world, true);
    await submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 3 },
      now: NOW,
    });
    const realLock = ratingInteraction.lockRatingInteraction;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const lockProbe = vi.spyOn(ratingInteraction, "lockRatingInteraction")
      .mockImplementation(async (...args) => {
        const rows = await realLock(...args);
        vi.setSystemTime(deadline);
        return rows;
      });
    try {
      await expect(submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId: world.rater.id,
        input: { stars: 5 },
      })).rejects.toMatchObject({ code: "rsvp_closed" });
      expect(await harness.db.select().from(ratings)).toHaveLength(1);
      expect(await harness.db.select().from(events).where(and(
        eq(events.matchId, world.match.id),
        eq(events.kind, "rating.submitted"),
      ))).toHaveLength(1);
    } finally {
      lockProbe.mockRestore();
      vi.useRealTimers();
    }
  });

  it("projects only currently reachable opponents without disclosing same-side blocks", async () => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    await configureSquadMatch(world);
    const service = createMatchService(harness.db);

    const optedOut = await service.get(world.match.id, world.rater.id);
    expect(optedOut.players.find((player) => player.id === world.secondPlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(true);
    expect(optedOut.players.find((player) => player.id === world.rateePlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(false);

    await harness.db.update(profiles).set({ allowCrossSquadRatings: true })
      .where(eq(profiles.userId, world.ratee.id));
    const optedIn = await service.get(world.match.id, world.rater.id);
    expect(optedIn.players.find((player) => player.id === world.rateePlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(true);

    await blockUser(harness.db, { blockerId: world.rater.id, blockedUserId: world.ratee.id });
    await blockUser(harness.db, { blockerId: world.rater.id, blockedUserId: world.secondRater.id });
    const blocked = await service.get(world.match.id, world.rater.id);
    expect(blocked.players.find((player) => player.id === world.rateePlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(false);
    expect(blocked.players.find((player) => player.id === world.secondPlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(true);

    await harness.db.delete(profiles).where(eq(profiles.userId, world.thirdRater.id));
    const missingProfile = await service.get(world.match.id, world.rater.id);
    expect(missingProfile.players.find((player) => player.id === world.thirdPlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(false);
  });

  it("projects whether an attended viewer has any rating candidates", async () => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    await harness.db.update(matchPlayers).set({ checkedInAt: null, attendance: "no_show" })
      .where(eq(matchPlayers.matchId, world.match.id));
    await harness.db.update(matchPlayers).set({ checkedInAt: KICKOFF, attendance: "present" })
      .where(eq(matchPlayers.id, world.raterPlayer.id));
    const service = createMatchService(harness.db);

    expect((await service.get(world.match.id, world.rater.id)).viewer.hasRatingCandidates)
      .toBe(false);

    await harness.db.update(matchPlayers).set({ attendance: "present" })
      .where(eq(matchPlayers.id, world.rateePlayer.id));
    expect((await service.get(world.match.id, world.rater.id)).viewer.hasRatingCandidates)
      .toBe(true);
  });

  it("Build 18's shipped rating filter still offers an opted-out opponent whom the server must refuse", async () => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    await configureSquadMatch(world, false);
    const detail = await createMatchService(harness.db).get(world.match.id, world.rater.id);
    expect(detail.viewer.canRate).toBe(true);
    // df5bce1:apps/mobile/src/view-models/rating.ts filters only checked-in,
    // account-backed players other than the viewer. The new optional consent
    // capability is stripped by Build 18 and cannot alter this old predicate.
    const build18Candidates = detail.players.filter(player => player.checkedInAt !== null &&
      player.userId !== null && player.userId !== world.rater.id);
    expect(build18Candidates.some(player => player.id === world.rateePlayer.id)).toBe(true);
    expect(detail.players.find(player => player.id === world.rateePlayer.id)
      ?.showAsRatingCandidateToViewer).toBe(false);
    await expect(submitRating(harness.db, {
      matchId: world.match.id, playerId: world.rateePlayer.id, raterId: world.rater.id,
      input: { stars: 4 }, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
    expect(await harness.db.select().from(ratings)).toEqual([]);
  });

  it("includes same-side and opted-in opponent ratings in one reveal quorum", async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    const away = await configureSquadMatch(world, true);
    await harness.db.update(matchPlayers).set({ squadId: away.id })
      .where(eq(matchPlayers.id, world.secondPlayer.id));

    for (const [raterId, stars] of [
      [world.rater.id, 5],
      [world.secondRater.id, 4.3],
      [world.thirdRater.id, 4],
    ] as const) {
      await submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId,
        input: { stars },
        now: NOW,
      });
    }
    await revealRatings(harness.db, {
      matchId: world.match.id,
      now: new Date(NOW.getTime() + 2 * 60_000),
    });

    expect((await createMatchService(harness.db).get(world.match.id, world.ratee.id)).ratingReceived)
      .toMatchObject({
        status: "revealed",
        averageStars: 4.4,
        raterNames: ["Rater", "Second", "Third"],
      });
  });

  it('projects only qualifying revealed recap aggregates and prefers the latest settled correction', async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    for (const raterId of [world.rater.id, world.secondRater.id, world.thirdRater.id]) {
      await submitRating(harness.db, { matchId: world.match.id, playerId: world.rateePlayer.id,
        raterId, input: { stars: 4 }, now: NOW });
    }
    for (const raterId of [world.rater.id, world.thirdRater.id]) {
      await submitRating(harness.db, { matchId: world.match.id, playerId: world.secondPlayer.id,
        raterId, input: { stars: 5 }, now: NOW });
    }
    await harness.db.insert(ratings).values({ matchId: world.match.id,
      raterId: world.secondRater.id, rateeId: world.secondRater.id, overall: 99 });
    const service = createMatchService(harness.db);
    expect((await service.get(world.match.id, world.rater.id)).recapRatings).toEqual([]);
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date(Date.now() - 60_000) })
      .where(eq(matches.id, world.match.id));
    expect((await service.get(world.match.id, world.rater.id)).recapRatings)
      .toEqual([{ playerId: world.rateePlayer.id, dayRating: 80 }]);
    await harness.db.insert(events).values([
      { matchId: world.match.id, kind: 'rating.lateness.corrected',
        payload: { revision: 2, players: { [world.ratee.id]: { adjustedDayScore: 73.4 } } } },
      { matchId: world.match.id, kind: 'rating.lateness.applied',
        payload: { revision: 1, players: { [world.ratee.id]: { adjustedDayScore: 76 } } } },
    ]);
    const corrected = (await service.get(world.match.id, world.rater.id)).recapRatings;
    expect(corrected).toEqual([{ playerId: world.rateePlayer.id, dayRating: 73 }]);
    expect(Object.keys(corrected![0]!)).toEqual(['playerId', 'dayRating']);
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date(Date.now() + 60_000) })
      .where(eq(matches.id, world.match.id));
    expect((await service.get(world.match.id, world.rater.id)).recapRatings).toEqual([]);
  });

  it.each(["rater_blocks_ratee", "ratee_blocks_rater"] as const)(
    "refuses a rating when participants block in either direction: %s",
    async (direction) => {
      const world = await seedWorld();
      await blockUser(harness.db, direction === "rater_blocks_ratee"
        ? { blockerId: world.rater.id, blockedUserId: world.ratee.id }
        : { blockerId: world.ratee.id, blockedUserId: world.rater.id });

      await expect(submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId: world.rater.id,
        input: { stars: 4 },
        now: NOW,
      })).rejects.toMatchObject({
        code: "forbidden",
        message: "This interaction is not available",
      } satisfies Partial<ApiError>);

      expect(await harness.db.select().from(ratings)).toEqual([]);
      expect(await harness.db.select().from(events).where(and(
        eq(events.matchId, world.match.id),
        eq(events.kind, "rating.submitted"),
      ))).toEqual([]);
    },
  );

  it.each(["rater", "ratee"] as const)(
    "refuses a rating when the %s profile is retained but no longer account-backed",
    async (participant) => {
      const world = await seedWorld();
      const deletedUserId = participant === "rater" ? world.rater.id : world.ratee.id;
      await harness.db.delete(accounts).where(eq(accounts.userId, deletedUserId));

      await expect(submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId: world.rater.id,
        input: { stars: 4 },
        now: NOW,
      })).rejects.toMatchObject({
        code: "forbidden",
        message: "This interaction is not available",
      } satisfies Partial<ApiError>);

      expect(await harness.db.select().from(ratings)).toEqual([]);
      expect(await harness.db.select().from(events).where(and(
        eq(events.matchId, world.match.id),
        eq(events.kind, "rating.submitted"),
      ))).toEqual([]);
    },
  );

  it("advertises the same checked-in window that the write enforces", async () => {
    const world = await seedWorld(new Date(Date.now() + 60 * 60_000));
    const detail = await createMatchService(harness.db).get(world.match.id, world.rater.id);
    expect(detail.viewer.canRate).toBe(true);
    expect(detail.ratingReceived).toEqual({ status: "pending" });
  });

  it("does not promise a result for a legacy match with no rating window", async () => {
    const world = await seedWorld();
    await harness.db.update(matches).set({ ratingsRevealAt: null })
      .where(eq(matches.id, world.match.id));
    const detail = await createMatchService(harness.db).get(world.match.id, world.ratee.id);
    expect(detail.ratingReceived).toBeNull();
  });

  it("reveals a lone stored rating without moving the profile, then stays idempotent", async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    await submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 5 },
      now: NOW,
    });
    const revealNow = new Date(NOW.getTime() + 2 * 60_000);

    await expect(revealRatings(harness.db, { matchId: world.match.id, now: revealNow }))
      .resolves.toEqual({ status: "revealed", updatedPlayers: 1 });
    await expect(revealRatings(harness.db, { matchId: world.match.id, now: revealNow }))
      .resolves.toEqual({ status: "already_revealed", updatedPlayers: 0 });

    const [profile] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, world.ratee.id));
    const [history] = await harness.db.select().from(ratingHistory);
    const [storedRating] = await harness.db.select().from(ratings);
    const [storedMatch] = await harness.db.select().from(matches)
      .where(eq(matches.id, world.match.id));
    const revealEvents = await harness.db.select().from(events).where(and(
      eq(events.matchId, world.match.id), eq(events.kind, "ratings.revealed"),
    ));
    expect(profile?.rating).toBe(80);
    expect(history).toMatchObject({ before: 80, after: 80, raterCount: 1 });
    expect(storedRating?.revealedAt).toEqual(revealNow);
    expect(storedMatch?.ratingsRevealedAt).toEqual(revealNow);
    expect(storedMatch?.status).toBe("settled");
    expect(revealEvents).toHaveLength(1);
    const detail = await createMatchService(harness.db).get(world.match.id, world.ratee.id);
    expect(detail.ratingReceived).toEqual({ status: "not_enough" });
  });

  it("refuses an early reveal without changing the match", async () => {
    const revealAt = new Date(NOW.getTime() + 60_000);
    const world = await seedWorld(revealAt);

    await expect(revealRatings(harness.db, { matchId: world.match.id, now: NOW }))
      .rejects.toMatchObject({ code: "rsvp_closed" } satisfies Partial<ApiError>);

    const [storedMatch] = await harness.db.select().from(matches)
      .where(eq(matches.id, world.match.id));
    expect(storedMatch?.ratingsRevealedAt).toBeNull();
    expect(storedMatch?.status).toBe("completed");
  });

  it("settles on schedule even when nobody submitted a rating", async () => {
    const world = await seedWorld(new Date(NOW.getTime() - 60_000));

    await expect(revealRatings(harness.db, { matchId: world.match.id, now: NOW }))
      .resolves.toEqual({ status: "revealed", updatedPlayers: 0 });

    const [storedMatch] = await harness.db.select().from(matches)
      .where(eq(matches.id, world.match.id));
    const histories = await harness.db.select().from(ratingHistory);
    expect(storedMatch?.ratingsRevealedAt).toEqual(NOW);
    expect(storedMatch?.status).toBe("settled");
    expect(histories).toHaveLength(0);
  });

  it("stores two raters but waits for a third before moving the profile", async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    for (const [raterId, stars] of [[world.rater.id, 5], [world.secondRater.id, 4]] as const) {
      await submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId,
        input: { stars },
        now: NOW,
      });
    }
    const [before] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, world.ratee.id));
    expect(before?.rating).toBe(80);

    await revealRatings(harness.db, {
      matchId: world.match.id,
      now: new Date(NOW.getTime() + 2 * 60_000),
    });
    const [after] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, world.ratee.id));
    const [history] = await harness.db.select().from(ratingHistory);
    expect(after?.rating).toBe(80);
    expect(history?.raterCount).toBe(2);
    expect(history?.matchScore).toBe(93);
    const detail = await createMatchService(harness.db).get(world.match.id, world.ratee.id);
    // Neither identities nor the aggregate may survive the sub-threshold privacy shape.
    expect(detail.ratingReceived).toEqual({ status: "not_enough" });
  });

  it("moves the profile when the third rating arrives", async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    for (const [raterId, stars] of [
      [world.rater.id, 5],
      [world.secondRater.id, 4.3],
      [world.thirdRater.id, 4],
    ] as const) {
      await submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId,
        input: { stars },
        now: NOW,
      });
    }

    await revealRatings(harness.db, {
      matchId: world.match.id,
      now: new Date(NOW.getTime() + 2 * 60_000),
    });

    const [after] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, world.ratee.id));
    expect(after?.rating).toBeGreaterThan(80);
    const detail = await createMatchService(harness.db).get(world.match.id, world.ratee.id);
    expect(detail.ratingReceived).toMatchObject({
      status: "revealed",
      averageStars: 4.4,
      raterNames: ["Rater", "Second", "Third"],
    });
  });

  it.each(["rater_blocks_ratee", "ratee_blocks_rater"] as const)(
    "keeps a rating that commits before a later block in either direction: %s",
    async (direction) => {
      const world = await seedWorld(new Date(NOW.getTime() + 60_000));
      for (const [raterId, stars] of [
        [world.rater.id, 5],
        [world.secondRater.id, 4.3],
        [world.thirdRater.id, 4],
      ] as const) {
        await submitRating(harness.db, {
          matchId: world.match.id,
          playerId: world.rateePlayer.id,
          raterId,
          input: { stars },
          now: NOW,
        });
      }
      await blockUser(harness.db, direction === "rater_blocks_ratee"
        ? { blockerId: world.rater.id, blockedUserId: world.ratee.id }
        : { blockerId: world.ratee.id, blockedUserId: world.rater.id });

      await revealRatings(harness.db, {
        matchId: world.match.id,
        now: new Date(NOW.getTime() + 2 * 60_000),
      });

      const [history] = await harness.db.select().from(ratingHistory);
      expect(history?.raterCount).toBe(3);
    },
  );

  it("places an older kickoff chronologically when later matches revealed first", async () => {
    const world = await seedWorld(new Date(NOW.getTime() + 60_000));
    const recentRating = computePlayerRating(Array.from(
      { length: 10 },
      () => ({ score: 99, raterCount: 3 }),
    ));
    const laterMatches = await harness.db.insert(matches).values(
      Array.from({ length: 10 }, (_, index) => ({
        slug: crypto.randomUUID().slice(0, 12),
        squadId: world.match.squadId,
        hostId: world.rater.id,
        venueId: world.match.venueId,
        kickoffAt: new Date(KICKOFF.getTime() + (index + 1) * 60_000),
        durationMin: 90,
        minPlayers: 2,
        status: "settled" as const,
        lockedAt: new Date(KICKOFF.getTime() - 60 * 60_000),
        ratingsRevealAt: new Date(NOW.getTime() - 2 * 60 * 60_000),
        ratingsRevealedAt: new Date(NOW.getTime() - 60 * 60_000),
      })),
    ).returning();
    await harness.db.insert(ratingHistory).values(laterMatches.map((match) => ({
      userId: world.ratee.id,
      matchId: match.id,
      before: 99,
      after: 99,
      matchScore: 99,
      raterCount: 3,
      ratingsStdDev: 0,
    })));
    await harness.db.update(profiles).set({ rating: recentRating })
      .where(eq(profiles.userId, world.ratee.id));
    for (const raterId of [world.rater.id, world.secondRater.id]) {
      await submitRating(harness.db, {
        matchId: world.match.id,
        playerId: world.rateePlayer.id,
        raterId,
        input: { stars: 1 },
        now: NOW,
      });
    }

    await revealRatings(harness.db, {
      matchId: world.match.id,
      now: new Date(NOW.getTime() + 2 * 60_000),
    });

    const [profile] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, world.ratee.id));
    const [currentHistory] = await harness.db.select().from(ratingHistory).where(and(
      eq(ratingHistory.userId, world.ratee.id),
      eq(ratingHistory.matchId, world.match.id),
    ));
    expect(profile?.rating).toBe(recentRating);
    expect(currentHistory).toMatchObject({
      matchScore: 50,
      after: recentRating,
      raterCount: 2,
    });
  });

  it("schedules one deterministic reveal message and records the handoff", async () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "https://ball.example/");
    const revealAt = new Date(NOW.getTime() + 60_000);
    const world = await seedWorld(revealAt);
    const publish = vi.fn().mockResolvedValue("message-1");

    await expect(scheduleRatingReveal(harness.db, { publish }, world.match.id))
      .resolves.toBe("scheduled");
    await expect(scheduleRatingReveal(harness.db, { publish }, world.match.id))
      .resolves.toBe("already_scheduled");
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith({
      destination: "https://ball.example/api/webhooks/qstash/rating-reveal",
      body: JSON.stringify({ matchId: world.match.id }),
      notBefore: revealAt,
      deduplicationId: `${world.match.id}_ratings_reveal`,
    });
  });
});
