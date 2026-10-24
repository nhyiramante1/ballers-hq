import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { matchPlayers, matches, profiles, ratingHistory, type Db } from '@campus-ball/db';
import { computePlayerRating, LATENESS_RULES_VERSION, settledArrivalRating } from '@campus-ball/shared/rating';
import { loadMatchForUpdate } from '../match/repository';
import { scheduleResultCardWarm } from '../match/result-card-warm';
import { loadLatenessAudits, recomputeLatenessInTransaction } from './lateness';

export const OWNER_LATENESS_MATCH_ID = '06e27242-8d49-4c5a-9c10-8dc12d5d08a7';
export const OWNER_LATENESS_REASON = 'owner applied 10-minute lateness rule';

/** One-match owner exception. Preview performs SELECTs only; apply uses the normal audit path. */
export async function backfillOwnerLateness(db: Db, args: { matchId: string; apply?: boolean; now?: Date }) {
  if (args.matchId !== OWNER_LATENESS_MATCH_ID) throw new Error('This exception is authorized for match ' + OWNER_LATENESS_MATCH_ID + ' only');
  const report = await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    if (!loaded.facts.ratingsRevealedAt || loaded.facts.cancelledAt) throw new Error('Match must already be revealed and not cancelled');
    const previous = await loadLatenessAudits(tx, args.matchId);
    if (!previous.size) throw new Error('Match has no recorded lateness audit; refusing to invent raw scores');
    const players = await tx.select().from(matchPlayers).where(eq(matchPlayers.matchId, args.matchId));
    const ids = [...previous.keys()].sort();
    const savedProfiles = await tx.select().from(profiles).where(inArray(profiles.userId, ids))
      .orderBy(asc(profiles.userId)).for('update');
    const rows = [];
    for (const userId of ids) {
      const prior = previous.get(userId)!;
      const player = players.find(row => row.userId === userId);
      const profile = savedProfiles.find(row => row.userId === userId);
      if (!player || !profile) throw new Error('Missing player or profile for ' + userId);
      const next = settledArrivalRating({ ...player, kickoffAt: loaded.facts.kickoffAt,
        rulesVersion: LATENESS_RULES_VERSION, rawEngineScore: prior.rawEngineScore,
        raterCount: prior.raterCount, averaging: prior.averaging });
      const history = await tx.select({ matchId: ratingHistory.matchId, score: ratingHistory.matchScore,
        raterCount: ratingHistory.raterCount, kickoffAt: matches.kickoffAt, durationMin: matches.durationMin,
        endedAt: matches.endedAt }).from(ratingHistory).innerJoin(matches, eq(matches.id, ratingHistory.matchId))
        .where(and(eq(ratingHistory.userId, userId), isNull(matches.cancelledAt)));
      if (!history.some(row => row.matchId === args.matchId)) throw new Error('Missing rating history for ' + userId);
      const end = (row: typeof history[number]) => row.endedAt?.getTime() ?? row.kickoffAt.getTime() + row.durationMin * 60_000;
      history.sort((a, b) => end(a) - end(b) || a.matchId.localeCompare(b.matchId));
      const overall = computePlayerRating(history.map(row => row.matchId === args.matchId
        ? { ...row, score: next.adjustedEngineScore } : row));
      rows.push({ userId, name: profile.displayName,
        old: { rulesVersion: prior.rulesVersion, deduction: prior.penalty, dayScore: prior.adjustedDayScore, overall: profile.rating },
        new: { rulesVersion: next.rulesVersion, deduction: next.penalty, dayScore: next.adjustedDayScore, overall } });
    }
    const changed = args.apply ? await recomputeLatenessInTransaction(tx, { matchId: args.matchId,
      reason: OWNER_LATENESS_REASON, now: args.now ?? new Date(), rulesVersionOverride: LATENESS_RULES_VERSION }) : 0;
    return { matchId: args.matchId, apply: args.apply === true, changed, players: rows };
  });
  if (report.changed) scheduleResultCardWarm(db, args.matchId);
  return report;
}
