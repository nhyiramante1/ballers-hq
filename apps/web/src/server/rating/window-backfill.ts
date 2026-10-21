import { and, desc, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';
import { events, matches, squads, type Db } from '@campus-ball/db';
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import type { DbLike } from '../match/repository';
import { syncMatchClockJobs } from '../qstash/match-clock';
import type { QStashClient } from '../qstash/client';
import { ratingBackfillDestination } from './backfill-destination';

type Match = typeof matches.$inferSelect;
type Report = {
  id: string;
  squad: string;
  end: string;
  oldAt: string;
  newAt: string;
  destination: string;
  action: 'reveal now' | 'reschedule';
  outcome?: string;
};

function eligible(match: Match) {
  return !match.ratingsRevealedAt && !match.cancelledAt && match.status !== 'cancelled' && !!match.ratingsRevealAt;
}

function deadline(match: Match) {
  const end = match.endedAt ?? new Date(match.kickoffAt.getTime() + match.durationMin * 60_000);
  return { end, newAt: new Date(end.getTime() + RATING_WINDOW_MS) };
}

async function pendingAttempt(db: DbLike, matchId: string, newAt: Date) {
  const rows = await db.select().from(events).where(and(eq(events.matchId, matchId),
    inArray(events.kind, ['rating.window.changed', 'rating.window.completed'])))
    .orderBy(desc(events.createdAt), desc(events.id));
  const completed = new Set(rows.flatMap(row => row.kind === 'rating.window.completed' &&
    row.payload && typeof row.payload === 'object' && 'attemptId' in row.payload ? [row.payload.attemptId] : []));
  return rows.find(row => row.kind === 'rating.window.changed' && !completed.has(row.id) &&
    row.payload && typeof row.payload === 'object' && 'newAt' in row.payload && row.payload.newAt === newAt.toISOString());
}

export async function backfillRatingWindow(db: Db, client: QStashClient | null, apply = false, now?: Date) {
  const destination = ratingBackfillDestination(apply);
  if (apply && !client) throw new Error('QStash must be configured before applying rating deadlines');
  const candidates = await db.select({ match: matches, squad: squads.name }).from(matches)
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(and(isNull(matches.ratingsRevealedAt), isNull(matches.cancelledAt),
      ne(matches.status, 'cancelled'), isNotNull(matches.ratingsRevealAt)));
  const report: Report[] = [];
  for (const { match, squad } of candidates) {
    const { end, newAt } = deadline(match);
    if (match.ratingsRevealAt!.getTime() === newAt.getTime() && !await pendingAttempt(db, match.id, newAt)) continue;
    report.push({ id: match.id, squad, end: end.toISOString(), oldAt: match.ratingsRevealAt!.toISOString(),
      newAt: newAt.toISOString(), destination, action: newAt <= (now ?? new Date()) ? 'reveal now' : 'reschedule' });
  }
  if (!apply) return report;
  for (const row of report) {
    const attempt = await db.transaction(async tx => {
      const [match] = await tx.select().from(matches).where(eq(matches.id, row.id)).for('update');
      if (!match || !eligible(match)) return null;
      const { newAt } = deadline(match);
      if (newAt.toISOString() !== row.newAt) return null;
      if (match.ratingsRevealAt!.getTime() === newAt.getTime()) {
        return await pendingAttempt(tx, match.id, newAt) ?? null;
      }
      await tx.update(matches).set({ ratingsRevealAt: newAt, updatedAt: now ?? new Date() }).where(eq(matches.id, match.id));
      const [event] = await tx.insert(events).values({ matchId: match.id, kind: 'rating.window.changed',
        payload: { oldAt: match.ratingsRevealAt!.toISOString(), newAt: row.newAt, windowMs: RATING_WINDOW_MS } }).returning();
      return event!;
    });
    if (!attempt) { row.outcome = 'changed concurrently; rerun dry-run'; continue; }
    const currentTime = now ?? new Date();
    const scheduled = await syncMatchClockJobs(db, client!, { matchId: row.id, clockEventId: attempt.id,
      now: currentTime, ratingWindowOnly: true });
    row.outcome = scheduled ? (new Date(row.newAt) <= currentTime ? 'reveal queued' : 'rescheduled')
      : 'changed concurrently; rerun dry-run';
    if (!scheduled) continue;
    await db.insert(events).values({ matchId: row.id, kind: 'rating.window.completed', payload: { attemptId: attempt.id } });
  }
  return report;
}
