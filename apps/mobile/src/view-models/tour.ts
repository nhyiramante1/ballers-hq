import { DEMO_SQUAD_NAME } from '@campus-ball/shared/squad';
/**
 * The feature walkthrough — CV-102, a card carousel rather than spotlight coach-marks.
 *
 * **Shape and timing are the owner's calls, made 2026-08-24.** Spotlight was rejected on cost:
 * it needs live-element measurement, the same `onLayout`/`ResizeObserver` unreliability that
 * just bit the jersey card on web. A card carousel needs no measurement and is reliable on web
 * preview and device alike.
 *
 * **The first four cards are owner-confirmed — see `WORKPLAN.md`'s 2026-08-24 entry, not this
 * comment. The fifth is not, and says so at its own definition.** This sentence has been wrong
 * twice: once asserting a confirmation nothing on the board could verify, and once surviving
 * unchanged while CV-107 added a card the owner has never seen. Scoped now to exactly the cards
 * it covers, because a blanket claim is what let a new card inherit an old approval. The board
 * remains the record; this file does not re-assert the claim.
 */

import type { AppMode, MatchPlayer, PlayerSummary, Squad } from '@campus-ball/shared/contract';

export const TOUR_PREVIEW = ['match', 'rsvp', 'squad', 'player', 'lineup'] as const;
export type TourPreview = (typeof TOUR_PREVIEW)[number];

export type TourCard = {
  id: string;
  title: string;
  body: string;
  preview: TourPreview;
};

/**
 * Bump this to re-show the tour to everyone, including people who dismissed an earlier
 * version — the dispatch's own acceptance test: "assert a bumped version re-shows, so a future
 * card addition actually reaches existing users rather than only new ones."
 */
export const CURRENT_TOUR_VERSION = 2;

export const TOUR_CARDS: readonly TourCard[] = [
  {
    id: 'call-ball',
    title: 'Call a match',
    body: 'Start a match — pick a pitch and a time, and your squad gets the call.',
    preview: 'match',
  },
  {
    id: 'say-if-in',
    title: "Say if you're in",
    body: "Tap in, tap out. Turning up is the one thing this app remembers about you.",
    preview: 'rsvp',
  },
  {
    id: 'your-squad',
    title: 'Your squad',
    body: 'Find your group or start one. Everything you play runs through it.',
    preview: 'squad',
  },
  {
    id: 'your-player-card',
    title: 'Your player card',
    body: 'Your shirt, your reliability, your rating. Show up and it shows.',
    preview: 'player',
  },
  {
    // CV-107's proposed fifth card. The owner must confirm this copy before the branch ships.
    id: 'build-lineup',
    title: 'Build the lineup',
    body: 'Generate balanced teams, then move players into the shape your match needs.',
    preview: 'lineup',
  },
] as const;

/** Static, local-only subjects for the real components rendered by the tour. */
export const TOUR_PLAYER: PlayerSummary = {
  id: '00000000-0000-4000-8000-00000000a001',
  displayName: 'Jordan Mensah',
  nickname: 'Jords',
  avatarUrl: null,
  snapHandle: null,
  positions: ['mid', 'fwd'],
  jerseyNo: 10,
  rating: 84,
  isProvisional: false,
  matchesPlayed: 18,
  badge: 'usually',
  showRate: 0.83,
  punctualityMinutes: -3,
  /**
   * False deliberately. The tour's sample player is fictional, and CV-111 is about to gate the
   * founding badge behind actually earning it — a walkthrough that shows the mark to somebody who
   * has not earned it would promise a thing the profile then refuses to draw.
   */
  isFoundingMember: false,
  ogBadgeRevealedAt: null,
};

export const TOUR_SQUADS: Squad[] = [
  tourSquad('b001', DEMO_SQUAD_NAME, 'riverside-fc', 24),
  tourSquad('b002', 'Monday 5v5', 'monday-5v5', 12),
];

export const TOUR_LINEUP: MatchPlayer[] = [
  tourLineupPlayer('1', 'Jordan Mensah', 'a', 'gk', 1, ['mid']),
  tourLineupPlayer('2', 'Ama Boateng', 'a', 'def', 4, ['def']),
  tourLineupPlayer('3', 'Micah Owens', 'a', 'fwd', 9, ['fwd']),
  tourLineupPlayer('4', 'Noah Mensimah', 'b', 'gk', 12, ['gk']),
  tourLineupPlayer('5', 'Samira Cole', 'b', 'def', 6, ['def', 'mid']),
  tourLineupPlayer('6', 'Eli Parker', 'b', 'fwd', 11, ['fwd']),
];

function tourSquad(suffix: string, name: string, handle: string, memberCount: number): Squad {
  return {
    id: `00000000-0000-4000-8000-00000000${suffix}`,
    name,
    handle,
    crest: null,
    memberCount,
    isArchived: false,
    isOwner: false,
    viewerRole: 'member',
    // CV-105's column. The tour's sample squads are ordinary public ones.
    visibility: 'public',
    timezone: 'America/Detroit',
  };
}

function tourLineupPlayer(
  suffix: string,
  displayName: string,
  team: 'a' | 'b',
  position: 'gk' | 'def' | 'mid' | 'fwd',
  jerseyNo: number,
  preferredPositions: Array<'gk' | 'def' | 'mid' | 'fwd'>,
): MatchPlayer {
  return {
    id: `00000000-0000-4000-8000-00000000c00${suffix}`,
    userId: `00000000-0000-4000-8000-00000000d00${suffix}`,
    displayName,
    avatarUrl: null,
    rsvp: 'in',
    rsvpAt: '2026-08-24T16:00:00.000Z',
    source: 'app',
    isVerified: true,
    checkedInAt: null,
    attendance: 'unknown',
    team,
    lineupSlot: { position, ordinal: 1 },
    badge: 'usually',
    rating: 80 + Number(suffix),
    jerseyNo,
    preferredPositions,
  };
}

/**
 * Whether this device should be shown the tour.
 *
 * Mirrors `needsOnboarding`'s shape deliberately — `onboardingVersion < CURRENT_ONBOARDING_
 * VERSION` — for the same reason: a version comparison rather than a boolean is what makes a
 * future card addition reach people who already saw an earlier one, without a second flag.
 * `null` (never seen, or an unreadable store) behaves as version 0.
 */
export function needsTour(seenVersion: number | null): boolean {
  return (seenVersion ?? 0) < CURRENT_TOUR_VERSION;
}

/**
 * Whether this walkthrough describes the mode the account is in — #11.
 *
 * **Every card is a player's card** ("Call a match", "Your squad", "Your player card"), and an
 * organiser's tabs have no Squad in them, so showing it to someone who chose "I'll organise"
 * explains an app they are not using. Until there is an organiser tour, organising mode gets none.
 * Nothing is written to the tour store here: the version stays owed, so an organiser who later
 * switches to playing is walked through the player screens then, when they first see them.
 * A missing mode is an older server, which only knows playing.
 */
export function tourAppliesTo(appMode: AppMode | null | undefined): boolean {
  return appMode !== 'organizing';
}

/** 1-indexed, for progress copy and dots — `"2 of 4"`, not `"1 of 3"`. */
export function tourStepNumber(index: number): number {
  return index + 1;
}

/**
 * Whether `index` is a real position in the card set.
 *
 * The screen advances and retreats by calling {@link nextTourIndex} /
 * {@link previousTourIndex} and should stop calling `onPress` once this reports false, rather
 * than trusting the button to have been disabled correctly — the property under test is "the
 * index never leaves the valid range," not "the button looked disabled."
 */
export function isValidTourIndex(index: number): boolean {
  return index >= 0 && index < TOUR_CARDS.length;
}

export function isFirstTourCard(index: number): boolean {
  return index === 0;
}

export function isLastTourCard(index: number): boolean {
  return index === TOUR_CARDS.length - 1;
}

/**
 * The index after "Next" — clamped, never past the end.
 *
 * Clamped rather than wrapped: a carousel that loops back to card 1 after the last one reads
 * as broken, not as a feature, and "Next" on the last card is relabelled "Done" precisely so
 * there is no state where advancing past the end is the only affordance offered.
 */
export function nextTourIndex(index: number): number {
  return Math.min(TOUR_CARDS.length - 1, index + 1);
}

/** The index after "Back" — clamped at the first card, mirroring {@link nextTourIndex}. */
export function previousTourIndex(index: number): number {
  return Math.max(0, index - 1);
}

/**
 * The primary control's label — "Next" until the last card, then "Done".
 *
 * A carousel that ends on a button still reading "Next" describes an action ("go forward")
 * that on the last card actually means something else ("finish"), which is the same
 * copy-versus-behaviour mismatch CV-95 and CN-B1 both found and fixed on other screens.
 */
export function primaryControlLabel(index: number): 'Next' | 'Done' {
  return isLastTourCard(index) ? 'Done' : 'Next';
}
