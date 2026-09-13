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
  viewer: {
    canRespondForAwaySquad?: boolean;
    viewerSquadId?: string | null;
    lineupView?: { mode: 'both' | 'ours'; visibleHome: boolean; visibleAway: boolean } | null;
  };
};

/**
 * **Whether this viewer can choose between the two drawings at all — item 10.**
 *
 * A choice only exists when there is something to choose between: the opposition must actually be
 * visible to this viewer. When the other squad keeps its lineup private the server redacts it, and
 * offering a "show both" control then would promise a view the server will not serve.
 */
export function canChooseLineupView(match: ViewedMatch): boolean {
  const view = match.viewer.lineupView ?? null;
  return view !== null && view.visibleHome && view.visibleAway;
}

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
  /**
   * **The viewer's own choice comes first, where they have one.** Redaction still decides what is
   * *possible* — a hidden opponent simply is not in the payload — but when both sides are visible
   * the reader may still prefer their own.
   */
  if (match.viewer.lineupView?.mode === 'ours') return 'own-side-only';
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

/**
 * **Which sides this editor may write to — owner review 4.**
 *
 * **Owner:** *"for an svs match when I go to lineup I can still drag players to both teams or both
 * sides of the pitch and not just my team."*
 *
 * **The server has always refused it.** Slice 3 raises `lineup_conflict` — *"A squad player cannot
 * be moved to the opposing side"* — and fixes a player's side from their persisted `squadId`. So
 * the editor was offering a drop that could only ever fail, which is the same defect as a rating
 * screen offering a rating the server will not accept.
 *
 * An ordinary match still owns both teams: that is the whole point of building teams from one
 * squad, and nothing about it changes.
 */
export function editableTeams(match: ViewedMatch, viewerId: string | null): ('a' | 'b')[] {
  if ((match.awaySquad ?? null) === null) return ['a', 'b'];
  return [viewedSquadId(match, viewerId) === match.squad.id ? 'a' : 'b'];
}

/** The players this editor may place: in a squad match, only the side it may write to. */
export function editablePlayers(match: ViewedMatch, viewerId: string | null): MatchPlayer[] {
  if ((match.awaySquad ?? null) === null) return match.players;
  const side = viewedSquadId(match, viewerId);
  return match.players.filter((player) => player.squadId === side);
}
