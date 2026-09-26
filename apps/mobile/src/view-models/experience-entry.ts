export type ExperienceMode = 'real' | 'guest';

/** The real/demo route tree must not exist until launch has chosen which data source owns it. */
export function experienceProductTreeVisible(mode: ExperienceMode | null): boolean {
  return mode !== null;
}

/** Keeps signed-out readers on a top-level route, never inside the authenticated tab tree. */
export function experienceEntryRedirect(
  mode: ExperienceMode | null,
  checkingSession: boolean,
  pathname: string,
): '/entry' | null {
  return !checkingSession && mode === null && pathname !== '/entry' ? '/entry' : null;
}

/**
 * Covers whichever route Expo restores until session resolution decides whether it belongs to
 * this launch. `ExperienceEntry` renders a neutral loading state while `checkingSession` is true,
 * so this does not flash the choice screen for a signed-in person. Once checking finishes, a
 * signed-out launch keeps the same cover in place until the redirect reaches `/entry`.
 */
export function experienceEntryOverlayVisible(
  mode: ExperienceMode | null,
  checkingSession: boolean,
  pathname: string,
): boolean {
  return pathname !== '/entry' && (checkingSession || mode === null);
}

/**
 * **A 401 while you are signing in is not an expired session — owner-reported 2026-08-24,
 * build 13 on device: "sign in to calvin ballers is broken… flashes for half a second and
 * then I am on the how do you want to enter screen again".**
 *
 * `MatchApiProvider` wires the API's `onUnauthorized` to the mode reset, which is right for a
 * session that dies mid-use and wrong for the two screens where being signed out is the normal
 * state. Choosing "Sign in" sets the mode to `real` *before* navigating, so on `/entry` and
 * `/sign-in` there is a live real API client and no session yet — every background call
 * (`OnboardingRedirect`'s `me()`, `PushRegistration`'s token POST) answers 401, each one reset
 * the mode to `null`, and `experienceEntryRedirect` then bounced the screen back to `/entry`.
 * The half-second the owner saw is the round trip.
 *
 * Only the *automatic* reset is suppressed. The explicit "Back to entry choices" button on the
 * sign-in screen calls `returnToChoices` directly and is unaffected.
 */
export function unauthorizedClearsMode(pathname: string): boolean {
  return pathname !== '/entry' && pathname !== '/sign-in';
}

/** Clears account-owned history before the entry choices replace it. */
export function postSessionNavigation(canDismiss: boolean): {
  dismissAll: boolean;
  href: '/entry';
} {
  return { dismissAll: canDismiss, href: '/entry' };
}
