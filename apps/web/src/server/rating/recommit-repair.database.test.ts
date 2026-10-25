import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matchPlayers, matches, profiles, ratingHistory, ratings, squadMembers, squads, users, venues } from '@campus-ball/db';
import { and, eq } from 'drizzle-orm';
import { computePlayerRating, LATENESS_RULES_VERSION, TEN_MINUTE_LATENESS_RULES_VERSION } from '@campus-ball/shared/rating';
import { revealRatings } from './service';
import { loadLatenessAudits, recomputeLatenessInTransaction } from './lateness';
import { repairRecommitLateness, RECOMMIT_REPAIR_REASON } from './recommit-repair';
import { createMatchService } from '../match/service';
import { FROZEN_PODIUM_SCORES_KIND, loadPodiumCardData } from '../match/podium-card';

describe('#390 historical commitment repair', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); });
  afterAll(async () => h?.close());
  afterEach(() => vi.restoreAllMocks());
  function first<T>(rows: T[]): T {
    const value = rows[0]; if (!value) throw new Error('Missing fixture row'); return value;
  }
  async function seed(out = -61, join = 60) {
    const now = new Date(), kickoff = new Date(now.getTime() - 30 * 60 * 60_000);
    const at = (minutes: number) => new Date(kickoff.getTime() + minutes * 60_000);
    const people = await h.db.insert(users).values(['Late member', 'Host', 'Peer', 'Other'].map(name =>
      ({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.test` }))).returning();
    const member = first(people), host = first(people.slice(1));
    await h.db.insert(accounts).values(people.map(user => ({ id: crypto.randomUUID(), userId: user.id, accountId: user.id, providerId: 'google' })));
    await h.db.insert(profiles).values(people.map(user => ({ userId: user.id, displayName: user.name, visibility: 'public' as const })));
    const squad = first(await h.db.insert(squads).values({ name: 'Recommit FC', normalizedHandle: crypto.randomUUID(), createdBy: host.id }).returning());
    await h.db.insert(squadMembers).values(people.map(user => ({ squadId: squad.id, userId: user.id })));
    const venue = first(await h.db.insert(venues).values({ name: 'Pitch', area: 'Campus', lat: 1, lng: 1 }).returning());
    const match = first(await h.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad.id, hostId: host.id,
      venueId: venue.id, kickoffAt: kickoff, durationMin: 180, minPlayers: 2, status: 'completed',
      endedAt: at(180), ratingsRevealAt: at(27 * 60) }).returning());
    const roster = await h.db.insert(matchPlayers).values(people.map((user, index) => ({ matchId: match.id,
      userId: user.id, rsvp: 'in' as const, isVerified: true, createdAt: at(-200),
      firstCommittedAt: at(-180), commitmentTracked: true, checkedInAt: at(index === 0 ? 146 : 0),
      attendance: index === 0 ? 'late' as const : 'present' as const }))).returning();
    const player = first(roster.filter(row => row.userId === member.id));
    await h.db.insert(events).values([
      { kind: 'rsvp.in', createdAt: at(-180) }, { kind: 'rsvp.out', createdAt: at(out) },
      { kind: 'rsvp.in', createdAt: at(join) },
    ].map(event => ({ ...event, matchId: match.id, userId: member.id })));
    for (const [index, target] of people.entries()) {
      await h.db.insert(ratings).values(people.filter(user => user.id !== target.id).map(user => ({
        matchId: match.id, raterId: user.id, rateeId: target.id, overall: 87 - index * 2 })));
    }
    await revealRatings(h.db, { matchId: match.id, now });
    return { now, at, match, member, host, player, people };
  }

  /**
   * Owner 10-25: the 5-minute schedule (v3) also corrects past reveals, only where it LOWERS a
   * penalty. A game revealed under v2 is reproduced by settling the member under v2 explicitly.
   * The Out here is after kickoff, so no re-commit reset is involved: this is the schedule alone.
   */
  async function revealedUnderV2(arrivalMinutes: number, out = 10, join = 20) {
    const f = await seed(out, join);
    await h.db.update(matchPlayers).set({ checkedInAt: f.at(arrivalMinutes) }).where(eq(matchPlayers.id, f.player.id));
    await h.db.transaction(tx => recomputeLatenessInTransaction(tx, { matchId: f.match.id, now: f.now, userIds: [f.member.id],
      rulesVersionOverride: TEN_MINUTE_LATENESS_RULES_VERSION, reason: 'test: as revealed under v2' }));
    expect((await loadLatenessAudits(h.db, f.match.id)).get(f.member.id)).toMatchObject({ rulesVersion: TEN_MINUTE_LATENESS_RULES_VERSION });
    return f;
  }

  it('lowers a 2-minutes-late v2 deduction to 0 under the 5-minute schedule', async () => {
    const f = await revealedUnderV2(2);
    expect((await loadLatenessAudits(h.db, f.match.id)).get(f.member.id)?.penalty).toBe(1);
    const report = await repairRecommitLateness(h.db);
    const row = report.rows.find(candidate => candidate.userId === f.member.id);
    expect(row).toMatchObject({ cause: 'schedule', old: { penalty: 1 }, next: { penalty: 0, rulesVersion: LATENESS_RULES_VERSION } });
    await repairRecommitLateness(h.db, { apply: true, expectedFingerprint: report.fingerprint, now: f.now });
    expect((await loadLatenessAudits(h.db, f.match.id)).get(f.member.id)).toMatchObject({ penalty: 0, rulesVersion: LATENESS_RULES_VERSION });
    expect((await repairRecommitLateness(h.db)).rows).toEqual([]);
  });

  it('never raises a deduction: 10.5 minutes late stays at the v2 penalty of 1, not v3 2', async () => {
    const f = await revealedUnderV2(10.5);
    expect((await loadLatenessAudits(h.db, f.match.id)).get(f.member.id)?.penalty).toBe(1);
    expect((await repairRecommitLateness(h.db)).rows.filter(row => row.userId === f.member.id)).toEqual([]);
  });

  it('a re-commit repair keeps the recorded rules when the 5-minute schedule would be harsher', async () => {
    // Out 2 h before kickoff, In again 30 min before: a fresh pre-kickoff streak, so lateness still
    // applies. 10.5 min late is 1 under v2 but 2 under v3; the repair must keep 1.
    const f = await revealedUnderV2(10.5, -120, -30);
    const row = (await repairRecommitLateness(h.db)).rows.find(candidate => candidate.userId === f.member.id);
    expect(row).toMatchObject({ cause: 'recommit', next: { penalty: 1, rulesVersion: TEN_MINUTE_LATENESS_RULES_VERSION } });
  });

  it('previews without writes, repairs ranking/history/overall, and keeps every podium score and version', async () => {
    const f = await seed();
    const service = createMatchService(h.db);
    const before = await service.get(f.match.id, f.member.id);
    const podium = await loadPodiumCardData(h.db, f.match.slug, f.now);
    const audit = (await loadLatenessAudits(h.db, f.match.id)).get(f.member.id);
    expect(audit?.penalty).toBeGreaterThan(0);
    const historyBefore = await h.db.select().from(ratingHistory);
    const eventsBefore = await h.db.select().from(events);
    const report = await repairRecommitLateness(h.db);
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({ playerId: f.player.id,
      old: { commitment: 'before_kickoff' }, next: { firstCommittedAt: f.at(60).toISOString(), commitment: 'walk_in', penalty: 0 } });
    expect(await h.db.select().from(ratingHistory)).toEqual(historyBefore);
    expect(await h.db.select().from(events)).toEqual(eventsBefore);
    await expect(repairRecommitLateness(h.db, { apply: true, expectedFingerprint: report.fingerprint, now: f.now }))
      .resolves.toMatchObject({ changed: 1, corrected: 1 });
    const corrected = (await loadLatenessAudits(h.db, f.match.id)).get(f.member.id);
    expect(corrected).toMatchObject({ penalty: 0, reason: 'walk_in', rulesVersion: audit?.rulesVersion });
    const after = await service.get(f.match.id, f.member.id);
    expect(after.dayRanking?.find(row => row.userId === f.member.id)?.score)
      .toBeGreaterThan(before.dayRanking?.find(row => row.userId === f.member.id)?.score ?? Infinity);
    const saved = await h.db.select().from(ratingHistory).where(eq(ratingHistory.userId, f.member.id));
    const profile = first(await h.db.select().from(profiles).where(eq(profiles.userId, f.member.id)));
    expect(profile.rating).toBeCloseTo(computePlayerRating(saved.map(row => ({ score: row.matchScore, raterCount: row.raterCount }))));
    expect(saved[0]?.matchScore).toBeGreaterThan(historyBefore.find(row => row.userId === f.member.id)?.matchScore ?? Infinity);
    expect(await loadPodiumCardData(h.db, f.match.slug, f.now)).toEqual(podium);
    const corrections = await h.db.select().from(events).where(eq(events.kind, 'rating.lateness.corrected'));
    expect(corrections).toHaveLength(1);
    expect(corrections[0]?.payload).toMatchObject({ reason: expect.stringContaining(RECOMMIT_REPAIR_REASON) });
    await expect(repairRecommitLateness(h.db, { apply: true, expectedFingerprint: report.fingerprint, now: f.now }))
      .resolves.toMatchObject({ changed: 0, corrected: 0 });
    expect((await h.db.select().from(events).where(eq(events.kind, 'rating.lateness.corrected')))).toHaveLength(1);
  });

  it.each([-59, 1])('does not repair a last-hour/after-kickoff withdrawal at %s', async out => {
    await seed(out);
    expect((await repairRecommitLateness(h.db)).rows).toEqual([]);
  });
  it('repairs a fresh pre-kickoff streak but preserves its lateness penalty', async () => {
    const f = await seed(-90, -30);
    const preview = await repairRecommitLateness(h.db);
    expect(preview.rows[0]).toMatchObject({ next: { commitment: 'before_kickoff', firstCommittedAt: f.at(-30).toISOString() } });
    expect(preview.rows[0]?.next.penalty).toEqual(preview.rows[0]?.old.penalty);
    await repairRecommitLateness(h.db, { apply: true, expectedFingerprint: preview.fingerprint, now: f.now });
    expect((await loadLatenessAudits(h.db, f.match.id)).get(f.member.id)?.penalty).toBeGreaterThan(0);
  });
  it('reports incomplete history for owner review instead of inventing an In timestamp', async () => {
    const f = await seed();
    await h.db.delete(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'rsvp.in'), eq(events.createdAt, f.at(60))));
    const preview = await repairRecommitLateness(h.db);
    expect(preview.rows).toEqual([]);
    expect(preview.skipped).toEqual([{ matchId: f.match.id, playerId: f.player.id,
      reason: 'Current In has no recorded rejoin after the qualifying Out' }]);
  });

  it('rejects stale fingerprints and missing approval inputs without applying anything', async () => {
    const f = await seed();
    const report = await repairRecommitLateness(h.db);
    await expect(repairRecommitLateness(h.db, { apply: true })).rejects.toThrow('fingerprint');
    await h.db.update(matchPlayers).set({ arrangedArrivalAt: f.at(30) }).where(eq(matchPlayers.id, f.player.id));
    await expect(repairRecommitLateness(h.db, { apply: true, expectedFingerprint: report.fingerprint })).rejects.toThrow('changed');
    expect(await h.db.select().from(events).where(eq(events.kind, FROZEN_PODIUM_SCORES_KIND))).toEqual([]);
  });

  it('keeps privacy live after freezing podium scores', async () => {
    const f = await seed();
    const preview = await repairRecommitLateness(h.db);
    await repairRecommitLateness(h.db, { apply: true, expectedFingerprint: preview.fingerprint, now: f.now });
    await h.db.update(profiles).set({ visibility: 'private' }).where(eq(profiles.userId, f.member.id));
    expect((await loadPodiumCardData(h.db, f.match.slug, f.now))?.players.some(player => player.id === f.player.id)).toBe(false);
  });

  it('does not freeze an unrelated player overall on a repaired podium', async () => {
    const f = await seed();
    const preview = await repairRecommitLateness(h.db);
    await repairRecommitLateness(h.db, { apply: true, expectedFingerprint: preview.fingerprint, now: f.now });
    const before = await loadPodiumCardData(h.db, f.match.slug, f.now);
    const hostPlayer = first(await h.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id))));
    expect(before?.players.some(player => player.id === hostPlayer.id)).toBe(true);
    await h.db.update(profiles).set({ rating: 99 }).where(eq(profiles.userId, f.host.id));
    const after = await loadPodiumCardData(h.db, f.match.slug, f.now);
    expect(after?.players.find(player => player.id === hostPlayer.id)?.currentRating).toBe(99);
  });

  it('leaves ordinary unrepaired podium current-overall displays live', async () => {
    const f = await seed();
    const before = await loadPodiumCardData(h.db, f.match.slug, f.now);
    const hostPlayer = first(await h.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id))));
    expect(before?.players.some(player => player.id === hostPlayer.id)).toBe(true);
    await h.db.update(profiles).set({ rating: 99 }).where(eq(profiles.userId, f.host.id));
    const after = await loadPodiumCardData(h.db, f.match.slug, f.now);
    expect(after?.players.find(player => player.id === hostPlayer.id)?.currentRating).toBe(99);
    expect(await h.db.select().from(events).where(eq(events.kind, FROZEN_PODIUM_SCORES_KIND))).toEqual([]);
  });

  it('also preserves the overall-score input on another already-revealed podium', async () => {
    const f = await seed();
    const other = first(await h.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: f.match.squadId,
      hostId: f.host.id, venueId: f.match.venueId, kickoffAt: f.at(-3000), durationMin: 180, minPlayers: 2,
      status: 'settled', ratingsRevealAt: f.at(-1000), ratingsRevealedAt: f.at(-900) }).returning());
    const originalRoster = await h.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id));
    await h.db.insert(matchPlayers).values(originalRoster.map(row => ({ ...row, id: crypto.randomUUID(), matchId: other.id })));
    const originalRatings = await h.db.select().from(ratings).where(eq(ratings.matchId, f.match.id));
    await h.db.insert(ratings).values(originalRatings.map(row => ({ ...row, id: crypto.randomUUID(), matchId: other.id })));
    const before = await loadPodiumCardData(h.db, other.slug, f.now);
    expect(before?.players.length).toBeGreaterThan(0);
    const preview = await repairRecommitLateness(h.db);
    await repairRecommitLateness(h.db, { apply: true, expectedFingerprint: preview.fingerprint, now: f.now });
    expect(await loadPodiumCardData(h.db, other.slug, f.now)).toEqual(before);
    expect(await h.db.select().from(events).where(eq(events.kind, FROZEN_PODIUM_SCORES_KIND))).toHaveLength(2);
  });

  it('rolls back snapshots, commitment and audit together if correction fails', async () => {
    const f = await seed();
    const preview = await repairRecommitLateness(h.db);
    const lateness = await import('./lateness');
    vi.spyOn(lateness, 'recomputeLatenessInTransaction').mockRejectedValueOnce(new Error('Atomic rollback witness'));
    await expect(repairRecommitLateness(h.db, { apply: true, expectedFingerprint: preview.fingerprint, now: f.now }))
      .rejects.toThrow('Atomic rollback witness');
    const saved = first(await h.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.player.id)));
    expect(saved.firstCommittedAt).toEqual(f.at(-180));
    expect(await h.db.select().from(events).where(eq(events.kind, FROZEN_PODIUM_SCORES_KIND))).toEqual([]);
    expect(await h.db.select().from(events).where(eq(events.kind, 'rating.lateness.corrected'))).toEqual([]);
  });
});
