import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { events, matchPlayers, matches, profiles, ratingHistory, type Db } from '@campus-ball/db';
import { latenessEnvelopeSchema, latenessAuditSchema, settledArrivalRating, computePlayerRating, type LatenessRatingAudit, type LatenessRulesVersion } from '@campus-ball/shared/rating';
import { loadMatchForUpdate, recordEvent, type DbLike } from '../match/repository';
import { scheduleResultCardWarm } from '../match/result-card-warm';

/** Immutable reveal/correction events are the audit store; old reveals have no adjustment. */
export async function loadLatenessAudits(db: DbLike, matchId: string): Promise<Map<string, LatenessRatingAudit>> {
  const rows = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, matchId), inArray(events.kind, ['rating.lateness.applied', 'rating.lateness.corrected']),
  ));
  return latenessAuditsFromPayloads(rows.map(row => row.payload));
}

export function latenessAuditsFromPayloads(payloads: readonly unknown[]): Map<string, LatenessRatingAudit> {
  const envelopes = payloads.flatMap(payload => {
    const parsed = latenessEnvelopeSchema.safeParse(payload);
    return parsed.success ? [parsed.data] : [];
  }).sort((a, b) => a.revision - b.revision);
  const result = new Map<string, LatenessRatingAudit>();
  for (const envelope of envelopes) for (const [userId, audit] of Object.entries(envelope.players)) result.set(userId, audit);
  return result;
}

/** Re-evaluate original raw aggregates, never subtract from an already adjusted history score. */
export async function recomputeLatenessInTransaction(tx: DbLike, args: {
  matchId: string; actorId?: string; reason: string; now: Date;
  /** Owner maintenance only. Ordinary corrections retain each recorded audit's rule. */
  rulesVersionOverride?: LatenessRulesVersion;
  /** Scoped maintenance must not silently correct unrelated players in the same match. */
  userIds?: readonly string[];
}): Promise<number> {
  if (!args.reason.trim()) throw new Error('An attendance correction needs an audit reason');
  const loaded = await loadMatchForUpdate(tx, args.matchId);
  if (!loaded.facts.ratingsRevealedAt || loaded.facts.cancelledAt) return 0;
  const previous = await loadLatenessAudits(tx, args.matchId);
  if (previous.size === 0) return 0; // Legacy reveals never acquire a retroactive penalty.
  const players = await tx.select().from(matchPlayers).where(eq(matchPlayers.matchId, args.matchId));
  const changed: Record<string, LatenessRatingAudit> = {};
  for (const player of players) {
    if (args.userIds && (!player.userId || !args.userIds.includes(player.userId))) continue;
    const prior = player.userId ? previous.get(player.userId) : undefined;
    if (!prior || !player.userId) continue;
    const next = settledArrivalRating({ ...player, kickoffAt: loaded.facts.kickoffAt,
      rulesVersion: args.rulesVersionOverride ?? prior.rulesVersion,
      rawEngineScore: prior.rawEngineScore, raterCount: prior.raterCount, averaging: prior.averaging });
    if (JSON.stringify(latenessAuditSchema.parse(next)) !== JSON.stringify(prior)) changed[player.userId] = next;
  }
  const ids = Object.keys(changed).sort();
  if (ids.length === 0) return 0;
  await tx.select({ userId: profiles.userId }).from(profiles).where(inArray(profiles.userId, ids))
    .orderBy(asc(profiles.userId)).for('update');
  for (const userId of ids) {
    await tx.update(ratingHistory).set({ matchScore: changed[userId]!.adjustedEngineScore })
      .where(and(eq(ratingHistory.matchId, args.matchId), eq(ratingHistory.userId, userId)));
    const history = await tx.select({ id: ratingHistory.id, matchId: ratingHistory.matchId,
      score: ratingHistory.matchScore, raterCount: ratingHistory.raterCount,
      kickoffAt: matches.kickoffAt, durationMin: matches.durationMin, endedAt: matches.endedAt,
    }).from(ratingHistory).innerJoin(matches, eq(matches.id, ratingHistory.matchId))
      .where(and(eq(ratingHistory.userId, userId), isNull(matches.cancelledAt)));
    const end = (row: typeof history[number]) => row.endedAt?.getTime() ?? row.kickoffAt.getTime()+row.durationMin*60_000;
    history.sort((a,b)=>end(a)-end(b)||a.matchId.localeCompare(b.matchId));
    const after = computePlayerRating(history);
    for (const row of history) await tx.update(ratingHistory).set({
      before: computePlayerRating(history.filter(other=>other.matchId!==row.matchId)), after,
    }).where(eq(ratingHistory.id,row.id));
    await tx.update(profiles).set({rating:after,updatedAt:args.now}).where(eq(profiles.userId,userId));
  }
  const auditRows = await tx.select({ payload: events.payload }).from(events).where(and(eq(events.matchId,args.matchId),
    inArray(events.kind,['rating.lateness.applied','rating.lateness.corrected'])));
  const revision = 1 + Math.max(0,...auditRows.map(row=>latenessEnvelopeSchema.safeParse(row.payload)).flatMap(row=>row.success?[row.data.revision]:[]));
  await recordEvent(tx,{kind:'rating.lateness.corrected',matchId:args.matchId,userId:args.actorId,createdAt:args.now,
    payload:{revision,reason:args.reason,players:changed,previous:Object.fromEntries(ids.map(id=>[id,previous.get(id)]))}});
  return ids.length;
}

/** Internal repair entry point; callers must already have authorization to correct attendance. */
export async function recomputeRevealedLateness(db: Db, args: {matchId:string;actorId?:string;reason:string;now?:Date}):Promise<number>{
  const changed=await db.transaction(tx=>recomputeLatenessInTransaction(tx,{...args,now:args.now??new Date()}));
  if(changed)scheduleResultCardWarm(db,args.matchId);
  return changed;
}
