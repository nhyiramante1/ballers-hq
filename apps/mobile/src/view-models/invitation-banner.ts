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
  viewer: {
    canRespondForAwaySquad?: boolean;
    canRespondForHomeSquad?: boolean;
    viewerSquadId?: string | null;
  };
  /** Additive organiser-seat state; absent on ordinary matches and older servers. */
  organizerId?: string | null;
  /** The organiser's display name. Null until the projection that carries it is deployed. */
  organizerName?: string | null;
  homeSquadResponse?: { status: InvitationStatus } | null;
  opponentResponse?: { status: InvitationStatus } | null;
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
        ? `You're in against ${home}`
        : side === 'home'
          ? `${away} are in`
          : `${away} are in against ${home}`,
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

/**
 * **An organiser fixture is answered by both squads, so the banner cannot speak from one chair.**
 *
 * `invitationBanner` above was written for a challenge, where one squad invites and the other
 * answers: every sentence has a sender and a recipient. A neutral organiser arranges a fixture
 * *between* two squads, so there is no "they challenged you" — both sides are recipients, and §2 of
 * the organiser design keeps the match in `draft` until both have accepted.
 *
 * **Nobody can RSVP in the meantime**, which is the fact most worth saying: `draft` refuses
 * check-in, so a squad that has accepted and is waiting on the other cannot start filling. The
 * challenge banner's *"your squad can keep filling meanwhile"* is exactly wrong here.
 *
 * **It says "an organiser" rather than naming them.** The wire carries `organizerId` and no display
 * name, so naming one would mean inventing it. Worth adding server-side — the owner's invitation
 * card design reads *"Abena Boateng, intramural organiser"*, and a name is most of what makes a
 * stranger's fixture trustworthy — but the screen will not guess it.
 */
export function organiserInvitationBanner(
  match: BanneredMatch,
  viewerId: string | null,
): InvitationBanner {
  const side = invitationSide(match, viewerId);
  const home = match.squad.name;
  const away = match.awaySquad?.name ?? 'The other squad';
  const homeStatus = match.homeSquadResponse?.status ?? 'pending';
  const awayStatus = match.opponentResponse?.status ?? 'pending';

  if (side === 'onlooker') {
    return {
      heading: 'BOTH SQUADS MUST ACCEPT',
      body: `${home}: ${sideWord(homeStatus)}. ${away}: ${sideWord(awayStatus)}.`,
      showsAnswer: false,
      isWarning: homeStatus === 'declined' || awayStatus === 'declined',
    };
  }

  const own = side === 'home' ? homeStatus : awayStatus;
  const other = side === 'home' ? awayStatus : homeStatus;
  const otherName = side === 'home' ? away : home;
  const mayAnswer = side === 'home'
    ? match.viewer.canRespondForHomeSquad === true
    : match.viewer.canRespondForAwaySquad === true;

  if (other === 'declined') {
    return {
      heading: 'FIXTURE OFF',
      body: `${otherName} said no, so this fixture will not happen.`,
      showsAnswer: false,
      isWarning: true,
    };
  }
  if (own === 'declined') {
    return {
      heading: 'YOU SAID NO',
      body: 'You turned this fixture down.',
      showsAnswer: false,
      isWarning: true,
    };
  }
  const arranger = match.organizerName ?? null;
  const ownName = side === 'home' ? home : away;

  if (own === 'pending') {
    /**
     * **A player who cannot answer must not be addressed as though they can.**
     *
     * This is the owner's original complaint about the challenge banner — *"why do I have accept or
     * decline"* — arriving by a new road. Side and authority are different questions: most people on
     * the home squad are on the invited side and cannot answer for it, so "YOU HAVE BEEN INVITED"
     * over a card with no buttons tells them to do something the screen will not let them do.
     *
     * It is also **the slice-3 screen for "a match nobody you know arranged"**: in the ordinary app a
     * match exists because somebody in your squad called it, and the one thing a player needs here is
     * that a neutral did, and that their own manager still decides.
     */
    if (!mayAnswer) {
      return {
        heading: 'YOUR SQUAD HAS BEEN INVITED',
        body: `${arranger === null ? 'An organiser' : arranger} arranged this fixture against ${otherName}. ${ownName}'s manager decides whether it happens — nobody can say they are in until both squads accept.`,
        showsAnswer: false,
        isWarning: false,
      };
    }
    return {
      heading: 'YOU HAVE BEEN INVITED',
      body: `${arranger === null ? 'An organiser' : arranger} arranged this fixture against ${otherName}. ${other === 'accepted'
        ? `${otherName} have accepted.`
        : `${otherName} have not answered yet either.`}`,
      showsAnswer: true,
      isWarning: false,
    };
  }
  return other === 'accepted'
    ? { heading: 'FIXTURE ON', body: `Both squads accepted. ${home} v ${away}.`, showsAnswer: false, isWarning: false }
    : {
      /** "Your squad is in", never "You're in": accepting for a squad is not playing in the match. */
      heading: 'WAITING ON THEM',
      body: `${ownName} are in. ${otherName} have not answered yet — nobody can say they are in until both squads accept.`,
      showsAnswer: false,
      isWarning: false,
    };
}

function sideWord(status: InvitationStatus): string {
  return status === 'accepted' ? 'accepted' : status === 'declined' ? 'said no' : 'not answered';
}

/**
 * **Accepting an organiser fixture always asks for a number, and that is the server's rule, not a
 * preference.** `writeOpponentResponse` treats settings as required whenever `organizerUserId` is
 * set, and reads the side-neutral `minPlayers` rather than `awayMinPlayers`, because either squad
 * may be the one answering.
 *
 * **`acceptChoice` above would return `plain` here and the accept would fail.** A fresh organiser
 * fixture has no `squadMatchSettings` at all — the neutral seat sets no minimum for anybody (§2), so
 * `homeMinPlayers` is null until the first squad accepts. That is precisely the *"I can't choose
 * accept"* failure documented above, reached by a different road: a one-tap Accept, refused by the
 * server with "Choose how many your squad needs" on a screen offering no way to choose.
 *
 * **Where the suggested number comes from.** If the other squad has already accepted, mirror its
 * number — that is what an opponent has asked for, and matching it is the common case. If nobody has
 * answered yet there is no anchor at all, so it offers **half the match's capacity**, which is the
 * only number on the fixture with any claim to being a side.
 */
export function organiserAcceptChoice(
  match: {
    squad: { name: string };
    awaySquad?: { name: string } | null;
    maxPlayers?: number | null;
    squadMatchSettings?: { homeMinPlayers: number | null; awayMinPlayers?: number | null } | null;
  },
  side: 'home' | 'away',
): AcceptChoice {
  const settings = match.squadMatchSettings ?? null;
  const otherMin = (side === 'home' ? settings?.awayMinPlayers : settings?.homeMinPlayers) ?? null;
  const otherName = (side === 'home' ? match.awaySquad?.name : match.squad.name) ?? 'The other squad';
  const cap = match.maxPlayers ?? null;
  const max = Math.min(MAX_SIDE, cap === null ? MAX_SIDE : cap - (otherMin ?? MIN_SIDE));
  if (max < MIN_SIDE) return { kind: 'full', opponentName: otherName };
  const suggested = otherMin ?? Math.floor((cap ?? 14) / 2);
  const initial = Math.min(Math.max(suggested, MIN_SIDE), max);
  return { kind: 'number', min: MIN_SIDE, max, initial, opponentName: otherName };
}
