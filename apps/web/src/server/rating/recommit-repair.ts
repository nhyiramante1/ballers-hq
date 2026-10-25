import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { events, matchPlayers, matches, profiles, ratingHistory, type Db } from '@campus-ball/db';
import { arrivalAttendance, arrivalCommitment, replayArrivalCommitment } from '@campus-ball/shared/arrivals';
import { LATENESS_RULES_VERSION, settledArrivalRating, type LatenessRulesVersion } from '@campus-ball/shared/rating';
import type { DbLike } from '../match/repository';
import { FROZEN_PODIUM_SCORES_KIND, capturePodiumScoresForRepair } from '../match/podium-card';
import { scheduleResultCardWarm } from '../match/result-card-warm';
import { loadLatenessAudits, recomputeLatenessInTransaction } from './lateness';

export const RECOMMIT_REPAIR_REASON = 'Current In streak after timely withdrawal, and the 5-minute lateness schedule (#390)';
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function plan(db: DbLike) {
  const source = await db.select({ player: matchPlayers, match: matches }).from(matchPlayers)
    .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
    .where(and(isNotNull(matches.ratingsRevealedAt), isNull(matches.cancelledAt), isNotNull(matchPlayers.userId)))
    .orderBy(asc(matches.id), asc(matchPlayers.id));
  const rows = [];
  const skipped: Array<{ matchId: string; playerId: string; reason: string }> = [];
  for (const matchId of [...new Set(source.map(row => row.match.id))]) {
    const prior = await loadLatenessAudits(db, matchId);
    const history = await db.select().from(events).where(and(eq(events.matchId, matchId),
      inArray(events.kind, ['rsvp.in', 'rsvp.out', 'rsvp.conditional', 'rsvp.waitlist', 'rsvp.promoted'])))
      .orderBy(asc(events.createdAt), asc(events.id));
    for (const { player, match } of source.filter(row => row.match.id === matchId)) {
      const revealedAt = match.ratingsRevealedAt;
      if (!player.userId || !revealedAt) continue;
      const trail = history.filter(event => event.userId === player.userId && event.createdAt <= revealedAt);
      const replay = replayArrivalCommitment(player.firstCommittedAt, match.kickoffAt,
        trail.map(event => ({ id: event.id, kind: event.kind, at: event.createdAt })));
      if (replay.ambiguous || (replay.reset && replay.firstCommittedAt === null && ['in', 'conditional'].includes(player.rsvp))) {
        skipped.push({ matchId, playerId: player.id, reason: replay.ambiguous
          ? 'In and qualifying Out have the same timestamp; ordering needs owner review'
          : 'Current In has no recorded rejoin after the qualifying Out' });
        continue;
      }
      const recommit = replay.reset && replay.firstCommittedAt?.getTime() !== player.firstCommittedAt?.getTime();
      const audit = prior.get(player.userId);
      // Owner 10-25: the 5-minute schedule also corrects past reveals, but only where it LOWERS a
      // penalty; just past each 10-minute mark it is one point harsher than v2, and a repair must
      // never raise anyone's deduction.
      if (!recommit && !(audit && audit.penalty > 0)) continue;
      const arrangedArrivalAt = recommit
        ? (replay.firstCommittedAt && replay.firstCommittedAt < match.kickoffAt ? player.arrangedArrivalAt : null)
        : player.arrangedArrivalAt;
      const nextPlan = recommit ? { ...player, firstCommittedAt: replay.firstCommittedAt, arrangedArrivalAt } : player;
      const attendance = recommit && player.checkedInAt && (player.attendance === 'present' || player.attendance === 'late')
        ? arrivalAttendance(nextPlan, match.kickoffAt, player.checkedInAt) : player.attendance;
      const settle = (rulesVersion: string) => settledArrivalRating({ ...nextPlan, attendance, kickoffAt: match.kickoffAt,
        rulesVersion, rawEngineScore: audit!.rawEngineScore, raterCount: audit!.raterCount, averaging: audit!.averaging });
      const recorded = audit ? settle(audit.rulesVersion) : null;
      const scheduled = audit ? settle(LATENESS_RULES_VERSION) : null;
      const next = recorded && scheduled && scheduled.penalty < recorded.penalty ? scheduled : recorded;
      const nextRulesVersion = (next === scheduled && scheduled !== null ? LATENESS_RULES_VERSION : audit?.rulesVersion ?? null) as LatenessRulesVersion | null;
      if (!recommit && !(audit && next && next.penalty < audit.penalty)) continue;
      const [profile] = await db.select().from(profiles).where(eq(profiles.userId, player.userId));
      const saved = await db.select().from(ratingHistory).where(eq(ratingHistory.userId, player.userId)).orderBy(asc(ratingHistory.id));
      rows.push({ matchId, slug: match.slug, playerId: player.id, userId: player.userId,
        old: { commitment: arrivalCommitment(player, match.kickoffAt), firstCommittedAt: player.firstCommittedAt?.toISOString() ?? null,
          arrangedArrivalAt: player.arrangedArrivalAt?.toISOString() ?? null, attendance: player.attendance,
          penalty: audit?.penalty ?? null },
        next: { commitment: arrivalCommitment(nextPlan, match.kickoffAt), firstCommittedAt: replay.firstCommittedAt?.toISOString() ?? null,
          arrangedArrivalAt: arrangedArrivalAt?.toISOString() ?? null, attendance,
          penalty: next?.penalty ?? null, rulesVersion: nextRulesVersion },
        cause: recommit ? (nextRulesVersion === LATENESS_RULES_VERSION && audit?.rulesVersion !== LATENESS_RULES_VERSION ? 'both' : 'recommit') : 'schedule',
        sourceHash: hash({ trail, audit, profile, saved, updatedAt: player.updatedAt, match }) });
    }
  }
  return { rows, skipped };
}

/** SELECT-only preview. Apply is one atomic batch and refuses a stale reviewed plan. */
export async function repairRecommitLateness(db: Db, options: {
  apply?: boolean; expectedFingerprint?: string; now?: Date;
} = {}) {
  if (options.apply && !/^[a-f0-9]{64}$/.test(options.expectedFingerprint ?? '')) throw new Error('Apply requires the reviewed --expect fingerprint');
  const preview = await plan(db);
  const initial = preview.rows;
  const fingerprint = hash(preview);
  if (!options.apply) return { mode: 'dry-run', fingerprint, rows: initial, skipped: preview.skipped, changed: 0, corrected: 0 };
  if (!initial.length && fingerprint !== options.expectedFingerprint) {
    const prior = await db.select({ payload: events.payload }).from(events).where(eq(events.kind, 'rating.recommit.repaired'));
    if (prior.some(row => row.payload && typeof row.payload === 'object' && 'fingerprint' in row.payload &&
        row.payload.fingerprint === options.expectedFingerprint)) return { mode: 'already-applied', fingerprint, rows: initial, skipped: preview.skipped, changed: 0, corrected: 0 };
  }
  if (fingerprint !== options.expectedFingerprint) throw new Error('Commitment or rating inputs changed; review a fresh dry run');
  if (!initial.length) return { mode: 'applied', fingerprint, rows: initial, skipped: preview.skipped, changed: 0, corrected: 0 };
  const affectedUsers = [...new Set(initial.map(row => row.userId))].sort();
  const result = await db.transaction(async tx => {
    // A corrected overall can change that player's numerical input on any past podium.
    const podiumMatches = await tx.select({ id: matches.id, slug: matches.slug, playerId: matchPlayers.id }).from(matches)
      .innerJoin(matchPlayers, eq(matchPlayers.matchId, matches.id))
      .where(and(inArray(matchPlayers.userId, affectedUsers), isNotNull(matches.ratingsRevealedAt), isNull(matches.cancelledAt)));
    const ids = [...new Set(podiumMatches.map(row => row.id))].sort();
    await tx.select({ id: matches.id }).from(matches).where(inArray(matches.id, ids)).orderBy(asc(matches.id)).for('update');
    await tx.select({ id: profiles.userId }).from(profiles).where(inArray(profiles.userId, affectedUsers)).orderBy(asc(profiles.userId)).for('update');
    const locked = await plan(tx);
    if (hash(locked) !== fingerprint) throw new Error('Inputs changed while acquiring locks; nothing applied');
    const current = locked.rows;
    const now = options.now ?? new Date();
    for (const match of new Map(podiumMatches.map(row => [row.id, row])).values()) {
      const [frozen] = await tx.select({ id: events.id }).from(events).where(and(eq(events.matchId, match.id), eq(events.kind, FROZEN_PODIUM_SCORES_KIND)));
      if (frozen) continue;
      const scores = await capturePodiumScoresForRepair(tx, match.slug, now);
      const affectedPlayerIds = new Set(podiumMatches.filter(row => row.id === match.id).map(row => row.playerId));
      if (scores) await tx.insert(events).values({ kind: FROZEN_PODIUM_SCORES_KIND, matchId: match.id, createdAt: now,
        // Only repaired users' numerical inputs can change because of this batch.
        // Other players must retain the ordinary live current-overall display.
        payload: scores.filter(score => affectedPlayerIds.has(score.id)) });
    }
    let corrected = 0;
    for (const row of current) await tx.update(matchPlayers).set({
      firstCommittedAt: row.next.firstCommittedAt ? new Date(row.next.firstCommittedAt) : null,
      commitmentTracked: true,
      arrangedArrivalAt: row.next.arrangedArrivalAt ? new Date(row.next.arrangedArrivalAt) : null,
      attendance: row.next.attendance, updatedAt: now,
    }).where(and(eq(matchPlayers.id, row.playerId), eq(matchPlayers.matchId, row.matchId)));
    for (const matchId of [...new Set(current.map(row => row.matchId))].sort()) {
      const players = current.filter(row => row.matchId === matchId);
      // Players moving to the 5-minute schedule are recomputed under it; the rest keep their recorded rules.
      const onSchedule = players.filter(row => row.next.rulesVersion === LATENESS_RULES_VERSION).map(row => row.userId);
      const recorded = players.filter(row => row.next.rulesVersion !== LATENESS_RULES_VERSION).map(row => row.userId);
      if (onSchedule.length) corrected += await recomputeLatenessInTransaction(tx, { matchId, now, userIds: onSchedule,
        rulesVersionOverride: LATENESS_RULES_VERSION, reason: `${RECOMMIT_REPAIR_REASON}; fingerprint ${fingerprint}` });
      if (recorded.length) corrected += await recomputeLatenessInTransaction(tx, { matchId, now, userIds: recorded,
        reason: `${RECOMMIT_REPAIR_REASON}; fingerprint ${fingerprint}` });
      await tx.insert(events).values({ kind: 'rating.recommit.repaired', matchId, createdAt: now,
        payload: { fingerprint, reason: RECOMMIT_REPAIR_REASON, players } });
    }
    return { mode: 'applied', fingerprint, rows: current, skipped: locked.skipped, changed: current.length, corrected };
  });
  for (const matchId of [...new Set(initial.map(row => row.matchId))]) scheduleResultCardWarm(db, matchId);
  return result;
}
