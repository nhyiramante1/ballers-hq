/**
 * The feature walkthrough — CV-102, a card carousel rather than spotlight coach-marks.
 *
 * **Shape and timing are the owner's calls, made 2026-08-24.** Spotlight was rejected on cost:
 * it needs live-element measurement, the same `onLayout`/`ResizeObserver` unreliability that
 * just bit the jersey card on web. A card carousel needs no measurement and is reliable on web
 * preview and device alike.
 *
 * **The copy below is PROPOSED and still awaits the owner** — corrected on review 2026-08-24,
 * where this line claimed the owner had confirmed it. They had not: CV-102's dispatch says
 * *"owner to confirm the copy"* and no confirmation exists on the board or anywhere else. It is
 * written from the real features and `DESIGN_DIRECTION.md`'s product truth that turning up is
 * what the app is about, and it is good enough to ship behind — but a later seat reading
 * "confirmed" would treat these four strings as settled product voice and build on them.
 */

/**
 * **A type-only import, deliberately.** `SymbolViewProps['name']` is the strict union
 * `ActionButtonIcon` also aliases — CV-101's review found that a loose `{ ios: string, ... }`
 * mapping lets a caller name a symbol that does not exist, and this module wants that same
 * compile-time guarantee. `import type` is erased entirely before this file reaches a runner,
 * unlike a value import of `SymbolView` itself — CV-101 found that reading `__DEV__` at module
 * load breaks vitest's test *collection* for anything that transitively imports it, which is
 * why `rsvp-control.test.tsx` needs `vi.mock('expo-symbols', …)`. A type-only import triggers
 * none of that: it is erased before this file reaches a runner, so this keeps the "no React
 * Native imports" promise the docblock above makes while still getting the strict typing.
 */
import type { SymbolViewProps } from 'expo-symbols';

export type TourIcon = SymbolViewProps['name'];

export type TourCard = {
  id: string;
  title: string;
  body: string;
  icon: TourIcon;
};

/**
 * Bump this to re-show the tour to everyone, including people who dismissed an earlier
 * version — the dispatch's own acceptance test: "assert a bumped version re-shows, so a future
 * card addition actually reaches existing users rather than only new ones."
 */
export const CURRENT_TOUR_VERSION = 1;

export const TOUR_CARDS: readonly TourCard[] = [
  {
    id: 'call-ball',
    title: 'Call Ball',
    body: 'Start a match — pick a pitch and a time, and your squad gets the call.',
    icon: { ios: 'sportscourt', android: 'sports_soccer', web: 'sports_soccer' },
  },
  {
    id: 'say-if-in',
    title: "Say if you're in",
    body: "Tap in, tap out. Turning up is the one thing this app remembers about you.",
    icon: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  },
  {
    id: 'your-squad',
    title: 'Your squad',
    body: 'Find your group or start one. Everything you play runs through it.',
    icon: { ios: 'person.3', android: 'groups', web: 'groups' },
  },
  {
    id: 'your-player-card',
    title: 'Your player card',
    body: 'Your shirt, your reliability, your rating. Show up and it shows.',
    icon: { ios: 'person.crop.square', android: 'badge', web: 'badge' },
  },
] as const;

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
