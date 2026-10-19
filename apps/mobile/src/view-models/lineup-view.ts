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
  opponentName?: string | null;
  players: MatchPlayer[];
  viewer: {
    canRespondForAwaySquad?: boolean;
    viewerSquadId?: string | null;
    lineupView?: { mode: 'both' | 'ours'; visibleHome: boolean; visibleAway: boolean } | null;
  };
  opponentResponse?: { status: 'pending' | 'accepted' | 'declined' } | null;
  /** Each side's own sharing permission — distinct from what this reader currently sees. */
  squadMatchSettings?: { homeSharesLineup: boolean; awaySharesLineup: boolean } | null;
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

/**
 * **Whether this viewer can choose between the two drawings at all — item 10.**
 *
 * **A choice exists exactly when the opposing squad shares its lineup.** That is a permission, and
 * it has to be read as one.
 *
 * The first version read the *effective* visibility flags instead, and Codex New found why that
 * cannot work: the server folds the reader's own preference into those flags. Choosing "only ours"
 * turns the opponent's flag off **even when they share** — so the control that set it disappeared
 * with the choice, "Show both squads" became unreachable, and a saved preference hid it on every
 * later read. A one-way switch. **Effective visibility cannot tell "they keep it private" from "I
 * chose not to look"**; only the opponent's own sharing flag can.
 *
 * An onlooker holds no side and so no preference; a legacy match carries no settings. Neither is
 * offered a choice.
 */
export function canChooseLineupView(match: ViewedMatch): boolean {
  const settings = match.squadMatchSettings ?? null;
  const side = match.viewer.viewerSquadId ?? null;
  if (settings === null || side === null) return false;
  if (side === match.squad.id) return settings.awaySharesLineup;
  if (side === (match.awaySquad?.id ?? null)) return settings.homeSharesLineup;
  return false;
}

/**
 * **The toggle is always on screen for a squad side — owner, 2026-09-14: "I can't see any button".**
 *
 * Hiding the control when the opponent keeps its lineup private was correct about permission and
 * wrong as a screen: an absent button reads as a missing feature. It is now shown **disabled, with
 * the reason**, whenever the reader holds a side. Only an onlooker or a legacy match has no toggle.
 */
export type LineupViewToggle =
  | { kind: 'hidden' }
  | { kind: 'available' }
  | { kind: 'unavailable'; reason: string };

export function lineupViewToggle(match: ViewedMatch): LineupViewToggle {
  const side = match.viewer.viewerSquadId ?? null;
  if ((match.squadMatchSettings ?? null) === null || side === null || (match.awaySquad ?? null) === null) {
    return { kind: 'hidden' };
  }
  // Walk-through, 2026-09-15: there is no opponent lineup to choose between until the challenge is accepted.
  const response = match.opponentResponse?.status ?? 'accepted';
  if (response !== 'accepted') return { kind: 'hidden' };
  if (canChooseLineupView(match)) return { kind: 'available' };
  const opponent = side === match.squad.id ? match.awaySquad?.name : match.squad.name;
  return { kind: 'unavailable', reason: `${opponent ?? 'The other squad'} keeps its lineup private` };
}

export function lineupView(match: ViewedMatch, viewerId: string | null): LineupView {
  const away = match.awaySquad ?? null;
  if (away === null) return match.opponentName == null ? 'both-sides' : 'own-side-only';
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

/** Both pitch renderers and their bench must partition this same visible roster. */
export function visibleLineupPlayers(match: ViewedMatch, viewerId: string | null): MatchPlayer[] {
  return lineupView(match, viewerId) === 'own-side-only' ? ownSidePlayers(match, viewerId) : match.players;
}

/** The viewed squad's whole roster, including substitutes with no slot. */
export function ownSidePlayers(match: ViewedMatch, viewerId: string | null): MatchPlayer[] {
  // A typed opponent has no away roster. Even legacy ordinary rows with no squadId belong to
  // this one home side; any old team-b placement must be rebuilt rather than drawn as ours.
  if ((match.awaySquad ?? null) === null && match.opponentName != null) {
    return match.players.filter((player) => player.team !== 'b');
  }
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
  if ((match.awaySquad ?? null) === null) return match.opponentName == null ? ['a', 'b'] : ['a'];
  return [viewedSquadId(match, viewerId) === match.squad.id ? 'a' : 'b'];
}

/** The players this editor may place: in a squad match, only the side it may write to. */
export function editablePlayers(match: ViewedMatch, viewerId: string | null): MatchPlayer[] {
  if ((match.awaySquad ?? null) === null) return match.players;
  const side = viewedSquadId(match, viewerId);
  return match.players.filter((player) => player.squadId === side);
}
