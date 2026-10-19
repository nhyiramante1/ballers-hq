import { and, desc, eq, notExists } from 'drizzle-orm';
import { events, matches, type Db } from '@campus-ball/db';
import { canRemoveFromHistory, historyRemovalAvailableAt, HIDDEN_HISTORY_EVENT } from '@campus-ball/shared/history-visibility';
import { loadMatchForUpdate, recordEvent, type DbLike } from './repository';
import { loadSquadMatchAuthority } from './authority';
import { notPlayedState } from './not-played-state';
import { ApiError } from '../errors';

/** One correlated predicate filters every list before loading expensive match details. */
export function visibleInHistory(db: DbLike) {
  return notExists(db.select({ id: events.id }).from(events).where(and(
    eq(events.matchId, matches.id), eq(events.kind, HIDDEN_HISTORY_EVENT),
  )));
}
export async function hiddenHistoryState(db: DbLike, matchId: string) {
  const [row] = await db.select({ createdAt: events.createdAt }).from(events).where(and(
    eq(events.matchId, matchId), eq(events.kind, HIDDEN_HISTORY_EVENT),
  )).orderBy(desc(events.createdAt)).limit(1);
  return row?.createdAt ?? null;
}
export async function removeMatchFromHistory(db: Db, args: { matchId: string; userId: string; now?: Date }): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId), match = loaded.match;
    if (!match) throw new ApiError('not_found', 'Match not found');
    const authority = await loadSquadMatchAuthority(tx, match, args.userId, now);
    if (!authority.canManageMatch) throw new ApiError('forbidden', 'Only a match controller can remove it from history');
    if (!match.cancelledAt) throw new ApiError('validation_failed', 'Only cancelled matches can be removed from history');
    if (await hiddenHistoryState(tx, match.id)) return;
    const notPlayed = await notPlayedState(tx, match);
    const availableAt = historyRemovalAvailableAt(match.cancelledAt, notPlayed?.createdAt);
    if (!canRemoveFromHistory({ cancelled: true, controller: true, availableAt, now })) {
      throw new ApiError('rsvp_closed', 'This match can still be reinstated. Wait until its undo window closes.');
    }
    await recordEvent(tx, { kind: HIDDEN_HISTORY_EVENT, matchId: match.id, userId: args.userId, createdAt: now,
      payload: { cancelledAt: match.cancelledAt.toISOString(), notPlayedAt: notPlayed?.createdAt.toISOString() ?? null } });
    await tx.update(matches).set({ updatedAt: now }).where(eq(matches.id, match.id));
  });
}
