import { and, eq, exists, gt, inArray, isNull, notExists, or, sql } from "drizzle-orm";
import { events, matches, type Db } from "@campus-ball/db";
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { OPEN_MATCH_CAP_MIN } from "@campus-ball/shared/match-rules";
import { scheduleMatchReminders } from "../qstash/service";
import type { QStashClient } from "../qstash/client";

/** Explicit deployment step, dry-run by default. Never reopens completed/adjudicated history. */
export async function adoptOpenEndedMatches(db: Db, client: QStashClient | null, apply = false, now = new Date()) {
  const eligible = and(
    isNull(matches.endedAt), isNull(matches.cancelledAt), isNull(matches.ratingsRevealedAt),
    inArray(matches.status, ['draft', 'filling', 'locked', 'at_risk', 'live']),
    or(
      gt(matches.kickoffAt, new Date(now.getTime() - OPEN_MATCH_CAP_MIN * 60_000)),
      sql`${matches.kickoffAt} + (${matches.durationMin} * interval '1 minute') > ${now.toISOString()}::timestamptz`,
      and(
        exists(db.select({ id: events.id }).from(events).where(and(eq(events.matchId, matches.id), eq(events.kind, 'match.open_ended.adopted')))),
        notExists(db.select({ id: events.id }).from(events).where(and(eq(events.matchId, matches.id), eq(events.kind, 'match.open_ended.scheduled')))),
      ),
    ),
    notExists(db.select({ id: events.id }).from(events).where(and(
      eq(events.matchId, matches.id), eq(events.kind, 'attendance.close.adjudicated'),
    ))),
  );
  const candidates = await db.select().from(matches).where(eligible);
  const result: Array<{ id: string; previousDurationMin: number; status: 'preview' | 'scheduled' }> = [];
  if (apply && !client) throw new Error('QStash must be configured before applying the rollout');
  for (const candidate of candidates) {
    const prior = await db.select({ kind: events.kind, payload: events.payload }).from(events).where(and(
      eq(events.matchId, candidate.id), inArray(events.kind, ['match.open_ended.adopted', 'match.open_ended.scheduled', 'qstash.scheduled']),
    ));
    const pending = prior.some(e => e.kind === 'match.open_ended.adopted') && !prior.some(e => e.kind === 'match.open_ended.scheduled');
    const hasCapJob = prior.some(e => e.kind === 'qstash.scheduled' && e.payload && typeof e.payload === 'object' &&
      'kind' in e.payload && e.payload.kind === 'automatic_full_time');
    if (candidate.durationMin === OPEN_MATCH_CAP_MIN && !pending && hasCapJob) continue;
    if (!apply) { result.push({ id: candidate.id, previousDurationMin: candidate.durationMin, status: 'preview' }); continue; }
    const oldJobs = await db.transaction(async tx => {
      const [match] = await tx.select().from(matches).where(and(eligible, eq(matches.id, candidate.id))).for('update');
      if (!match) return null;
      const jobs = await tx.select({ payload: events.payload }).from(events).where(and(eq(events.matchId, match.id), eq(events.kind, 'qstash.scheduled')));
      await tx.update(matches).set({ durationMin: OPEN_MATCH_CAP_MIN,
        ratingsRevealAt: new Date(match.kickoffAt.getTime() + OPEN_MATCH_CAP_MIN * 60_000 + RATING_WINDOW_MS), updatedAt: now,
      }).where(eq(matches.id, match.id));
      const [attempt] = await tx.insert(events).values({ matchId: match.id, kind: 'match.open_ended.adopted',
        payload: { previousDurationMin: match.durationMin, capMinutes: OPEN_MATCH_CAP_MIN } }).returning({ id: events.id });
      return { jobs, attemptId: attempt!.id };
    });
    if (!oldJobs) continue;
    const ids = [...new Set(oldJobs.jobs.flatMap(({ payload }) => payload && typeof payload === 'object' &&
      'messageId' in payload && typeof payload.messageId === 'string' ? [payload.messageId] : []))];
    await Promise.allSettled(ids.map(id => client!.cancel(id)));
    // Distinct IDs avoid QStash's dedup cache swallowing replacements for the old duration.
    // An interrupted run remains pending in events and is picked up on the next invocation.
    await scheduleMatchReminders(db, client!, { matchId: candidate.id, kickoffAt: candidate.kickoffAt,
      durationMin: OPEN_MATCH_CAP_MIN, now, deduplicationSuffix: `open_ended_v1_${oldJobs.attemptId.replaceAll('-', '')}` });
    await db.insert(events).values({ matchId: candidate.id, kind: 'match.open_ended.scheduled' });
    result.push({ id: candidate.id, previousDurationMin: candidate.durationMin, status: 'scheduled' });
  }
  return result;
}
