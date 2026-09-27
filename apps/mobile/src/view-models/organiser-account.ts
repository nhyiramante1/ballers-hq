import type { AppMode } from '@campus-ball/shared/contract';

/**
 * **An organiser is not a player — owner, 2026-09-26 (option A of three).**
 *
 * In organising mode the player's Profile tab (the shirt, the rating, "add a nickname") is replaced
 * by a trimmed Account screen, and Account leaves out what only a player has: nickname, shirt
 * number, positions, "public profile", "let opponents rate me" and the lineup default. Hidden, not
 * cleared — one account holds both roles, so switching back to playing shows them unchanged.
 * Name and Snapchat stay: squads need to recognise and reach whoever runs their fixture.
 */
export function showsPlayerSettings(appMode: AppMode | null | undefined): boolean {
  return appMode !== 'organizing';
}

/** The third tab's name: the route stays `profile`, as Home's stays `index` when it reads Fixtures. */
export function accountTabLabel(appMode: AppMode | null | undefined): 'Profile' | 'Account' {
  return showsPlayerSettings(appMode) ? 'Profile' : 'Account';
}

/**
 * The one notifications switch, in the words of the mode. It is the same server flag either way —
 * `matchNotificationsEnabled` gates every push token lookup, organiser pushes included — so the
 * organiser wording is a description of what already happens, not a second setting.
 */
export function notificationsCopy(appMode: AppMode | null | undefined): { title: string; detail: string } {
  return showsPlayerSettings(appMode)
    ? { title: 'Match updates', detail: 'New balls, lock status, lineups, cancellations, and kickoff reminders.' }
    : { title: 'Fixture updates', detail: 'Squads accepting or declining, results reported, and cancellations.' };
}
