import type { MatchPlayer } from '@campus-ball/shared/contract';

import { invitationSide } from './invitation-banner';

/**
 * **Which pitch a match gets — CV-185.**
 *
 * An ordinary match puts both teams on one pitch seen from above, because both teams are ours to
 * arrange. A squad match against another squad is not that: the opposition picks its own eleven,
 * and until it has, half the pitch would be empty. So the rule below is about evidence, not
 * policy — it asks whether the other squad has actually placed anyone, and nothing about whether
 * it is *allowed* to keep them hidden. That question belongs to the visibility addendum and is
 * deliberately not decided here.
 */
export type LineupView = 'both-sides' | 'own-side-only';

export type ViewedMatch = {
  squad: { id: string; name: string };
  awaySquad?: { id: string; name: string } | null;
  players: MatchPlayer[];
  viewer: { canRespondForAwaySquad?: boolean };
};

/**
 * The side the viewer is looking from.
 *
 * **This used to read the roster alone, and it named the wrong squad.** An invited squad's members
 * have no row in the host's match until they answer, so the fallback handed them the *opposition*
 * as their own side — the owner saw "Knollcrest United · the other squad has not shared theirs" on
 * a challenge sent *to* Riverside FC. One inference for the whole screen fixes it: `invitationSide`
 * reads answer authority before roster membership, exactly as the accepted settings addendum says.
 */
export function viewedSquadId(match: ViewedMatch, viewerId: string | null): string {
  const side = invitationSide(match, viewerId);
  if (side === 'away') return match.awaySquad?.id ?? match.squad.id;
  return match.squad.id;
}

export function lineupView(match: ViewedMatch, viewerId: string | null): LineupView {
  const away = match.awaySquad ?? null;
  if (away === null) return 'both-sides';
  const shown = viewedSquadId(match, viewerId);
  const otherSideIsPlaced = match.players.some(
    (player) => player.squadId !== null && player.squadId !== shown && player.lineupSlot !== null,
  );
  return otherSideIsPlaced ? 'both-sides' : 'own-side-only';
}

/** The players drawn on a single-side pitch: the viewed squad's, and only those placed. */
export function ownSidePlayers(match: ViewedMatch, viewerId: string | null): MatchPlayer[] {
  const shown = viewedSquadId(match, viewerId);
  return match.players.filter((player) => player.squadId === shown);
}
