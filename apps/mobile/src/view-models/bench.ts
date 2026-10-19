import { comingLater } from '@campus-ball/shared/arrivals';
import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import type { MatchDetail } from '@campus-ball/shared/contract';

type Player = MatchDetail['players'][number];

/**
 * **Who is confirmed and not on the pitch — owner, 2026-09-22.**
 *
 * A bench is not a new kind of record: it is everybody who said they are playing and does not hold
 * a slot, which is what an empty slot has always meant. Naming it lets the match screen answer the
 * question a substitute actually has, which is whether the manager has them down as available.
 *
 * **Only once somebody has been placed.** Before a lineup exists nobody is benched — they are
 * simply unarranged — and calling a whole confirmed squad "the bench" would be a lie told by a
 * component with no lineup to draw.
 */
export function benchPlayers(players: readonly Player[]): Player[] {
  const anyPlaced = players.some((player) => player.lineupSlot !== null);
  if (!anyPlaced) return players.filter(comingLater);
  return players.filter((player) => (countsAsConfirmed(player) || comingLater(player)) && player.lineupSlot === null);
}
