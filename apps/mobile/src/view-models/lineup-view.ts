import type { MatchPlayer } from '@campus-ball/shared/contract';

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
  squad: { id: string };
  awaySquad?: { id: string } | null;
  players: MatchPlayer[];
};

/**
 * The side the viewer is looking from. A squad match carries the side on `squadId`; when the
 * viewer has no row — a guest, or someone browsing — the home squad is the side on show, which is
 * the same side the match is titled from.
 */
export function viewedSquadId(match: ViewedMatch, viewerId: string | null): string {
  const mine = match.players.find((player) => player.userId === viewerId)?.squadId ?? null;
  return mine ?? match.squad.id;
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
