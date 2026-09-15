import type { MatchStatus } from '@campus-ball/shared';
import type { MatchPlayer } from '@campus-ball/shared/contract';

/**
 * **Whose screen is this? — the owner, looking at a challenge they did not send.**
 *
 * **Owner:** *"if riverside fc has not accepted and they are my squad it doesn't make sense to say
 * my squad can keep filling meanwhile… why do I have accept or decline because if the other team
 * has not accepted what does the accept on my screen do since I would have called the match."*
 *
 * The banner was written once, from the caller's chair, and shown to both squads. Every sentence
 * called the away squad *them* — so the invited squad, whose *them* is the home squad, read
 * "Riverside FC has not answered yet" directly above an **Accept** button. Accept what?
 *
 * **So the side comes first and the words follow from it.** There is no explicit side on the wire
 * yet — the accepted settings addendum adds one — so it is inferred here, and inferred in the
 * order that addendum sets out: **authority first, roster membership second.** Answering for the
 * away squad is a capability the server already grants, and it is a stronger statement than a
 * player row, which a squad member may not have at all.
 */
export type InvitationSide = 'home' | 'away' | 'onlooker';

export type InvitationStatus = 'pending' | 'accepted' | 'declined';

export type BanneredMatch = {
  squad: { id: string; name: string };
  awaySquad?: { id: string; name: string } | null;
  players: MatchPlayer[];
  viewer: { canRespondForAwaySquad?: boolean; viewerSquadId?: string | null };
};

/**
 * **The server states the side now — item 10 — and that is the whole point.**
 *
 * This inferred it, because there was nothing durable to read: `canRespondForAwaySquad` means *may
 * answer now* and goes false the moment it is used, and an away owner who answers without RSVPing
 * holds no player row. Between those two, an away controller became an onlooker the instant they
 * accepted: the own-squad star vanished and the screen spoke about them in the third person.
 *
 * `viewerSquadId` is that durable fact. **The inference stays only as a fallback for older
 * payloads**, which cannot carry the field and must still produce a sensible screen.
 */
export function invitationSide(match: BanneredMatch, viewerId: string | null): InvitationSide {
  const stated = match.viewer.viewerSquadId ?? null;
  if (stated !== null) {
    if (stated === match.squad.id) return 'home';
    if (stated === (match.awaySquad?.id ?? null)) return 'away';
    return 'onlooker';
  }
  if (match.viewer.canRespondForAwaySquad === true) return 'away';
  const mine = match.players.find((player) => player.userId === viewerId)?.squadId ?? null;
  if (mine === null) return 'onlooker';
  if (mine === match.squad.id) return 'home';
  if (mine === (match.awaySquad?.id ?? null)) return 'away';
  return 'onlooker';
}

/** The squad this viewer belongs to, or null when they belong to neither. */
export function viewerSquadName(match: BanneredMatch, viewerId: string | null): string | null {
  const side = invitationSide(match, viewerId);
  if (side === 'home') return match.squad.name;
  if (side === 'away') return match.awaySquad?.name ?? null;
  return null;
}

export type InvitationBanner = {
  heading: string;
  body: string;
  /** Accept and Decline belong to the invited squad alone, and only while nobody has answered. */
  showsAnswer: boolean;
  isWarning: boolean;
};

/**
 * **A challenge stops being news once the match is over — owner-reported.**
 *
 * A completed match against Northgate still read *"CHALLENGE ACCEPTED — Northgate Athletic are in.
 * Each squad locks on its own number."* Nothing locks any more; the recap and the ratings are what
 * the screen is for by then. The title still names both squads, so nothing is lost by going quiet.
 */
export function invitationBannerApplies(matchStatus: MatchStatus): boolean {
  return matchStatus !== 'completed' && matchStatus !== 'settled' && matchStatus !== 'cancelled';
}

export function invitationBanner(
  match: BanneredMatch,
  status: InvitationStatus,
  viewerId: string | null,
): InvitationBanner {
  const side = invitationSide(match, viewerId);
  const home = match.squad.name;
  const away = match.awaySquad?.name ?? 'The other squad';
  const isWarning = status === 'declined';

  if (status === 'pending') {
    const showsAnswer = side === 'away' && match.viewer.canRespondForAwaySquad === true;
    if (side === 'away') {
      return {
        heading: 'YOU HAVE BEEN CHALLENGED',
        body: `${home} challenged you. Your squad can keep filling meanwhile — the match cannot lock until you answer.`,
        showsAnswer,
        isWarning,
      };
    }
    if (side === 'home') {
      return {
        heading: 'AWAITING THEIR ANSWER',
        body: `${away} have not answered yet. Your squad can keep filling meanwhile — the match cannot lock until they accept.`,
        showsAnswer: false,
        isWarning,
      };
    }
    return {
      heading: 'AWAITING AN ANSWER',
      body: `${away} have not answered ${home} yet.`,
      showsAnswer: false,
      isWarning,
    };
  }

  if (status === 'accepted') {
    return {
      heading: 'CHALLENGE ACCEPTED',
      body: side === 'away'
        ? `You are in against ${home}. Each squad locks on its own number.`
        : side === 'home'
          ? `${away} are in. Each squad locks on its own number.`
          : `${away} are in against ${home}. Each squad locks on its own number.`,
      showsAnswer: false,
      isWarning,
    };
  }

  return {
    heading: 'CHALLENGE DECLINED',
    body: side === 'away'
      ? `You said no. ${home} can keep the match for their own squad, or call it off.`
      : side === 'home'
        ? `${away} said no. You can convert this to an in-squad match or cancel it.`
        : `${away} said no to ${home}.`,
    showsAnswer: false,
    isWarning,
  };
}

/**
 * **What accepting a challenge asks for — owner, 2026-09-15: "I can't choose accept".**
 *
 * Item 10 made the away squad set its own lock number when it answers, and the server refuses an
 * accept without one. The screen still sent a bare accept, so every challenge carrying settings came
 * back "Choose how many your squad needs" on a screen that offered no way to choose. A legacy
 * challenge (no settings) still accepts with one tap.
 */
export type AcceptChoice =
  | { kind: 'plain' }
  | { kind: 'number'; min: number; max: number; initial: number; opponentName: string }
  | { kind: 'full'; opponentName: string };

const MIN_SIDE = 2;
const MAX_SIDE = 30;

export function acceptChoice(match: {
  squad: { name: string };
  maxPlayers?: number | null;
  squadMatchSettings?: { homeMinPlayers: number } | null;
}): AcceptChoice {
  const settings = match.squadMatchSettings ?? null;
  if (settings === null) return { kind: 'plain' };
  const cap = match.maxPlayers ?? null;
  const max = Math.min(MAX_SIDE, cap === null ? MAX_SIDE : cap - settings.homeMinPlayers);
  if (max < MIN_SIDE) return { kind: 'full', opponentName: match.squad.name };
  const initial = Math.min(Math.max(settings.homeMinPlayers, MIN_SIDE), max);
  return { kind: 'number', min: MIN_SIDE, max, initial, opponentName: match.squad.name };
}
