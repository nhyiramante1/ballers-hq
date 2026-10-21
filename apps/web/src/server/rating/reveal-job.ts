import type { Db } from '@campus-ball/db';
import { revealRatings } from './service';
import { notifyRatingsRevealed } from '../push/rating-events';
import { bestEffortApnsSender } from '../push/runtime';

export async function runRatingRevealJob(db: Db, matchId: string, now?: Date) {
  const outcome = await revealRatings(db, { matchId, now });
  if (outcome.status === 'revealed') {
    await notifyRatingsRevealed(db, bestEffortApnsSender(), matchId);
  }
  return outcome;
}
