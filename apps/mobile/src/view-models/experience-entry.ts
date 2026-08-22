export type ExperienceMode = 'real' | 'guest';

/** Keeps signed-out readers on a top-level route, never inside the authenticated tab tree. */
export function experienceEntryRedirect(
  mode: ExperienceMode | null,
  checkingSession: boolean,
  pathname: string,
): '/entry' | null {
  return !checkingSession && mode === null && pathname !== '/entry' ? '/entry' : null;
}

/** The temporary cover is needed only while routing to `/entry`; there it would hide itself. */
export function experienceEntryOverlayVisible(
  mode: ExperienceMode | null,
  pathname: string,
): boolean {
  return mode === null && pathname !== '/entry';
}

/** Clears account-owned history before the entry choices replace it. */
export function postSessionNavigation(canDismiss: boolean): {
  dismissAll: boolean;
  href: '/entry';
} {
  return { dismissAll: canDismiss, href: '/entry' };
}
