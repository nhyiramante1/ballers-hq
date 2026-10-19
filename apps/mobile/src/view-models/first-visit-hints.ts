/**
 * **First-visit hints — owner, 2026-09-28: "1" of what remains.** One short card, the first time a
 * screen is opened on this device, saying what the screen is for. Dismissed once, never again.
 *
 * Kept to the screens where the app does something a newcomer would not guess (conditional RSVPs,
 * show rates, per-fixture scheduling). Each is two sentences at most: a hint that needs a third is
 * a screen that needs redesigning, not explaining.
 */
export const FIRST_VISIT_HINTS = {
  'match-rsvp': {
    title: 'Say if you’re in',
    body: '“In if it locks” counts toward the lock number, then becomes a firm yes when the match locks. Check in when you reach the pitch.',
  },
  'squad': {
    title: 'Your squad',
    body: 'Call a match from here and everyone in the squad gets it. Invite people with a link, and see who always turns up.',
  },
  'profile': {
    title: 'Your player card',
    body: 'Your show rate and rating come from matches you actually play. Teammates rate each other anonymously after each game.',
  },
  'competitions': {
    title: 'Run a competition',
    body: 'Start a league or a knockout cup between squads. The table and the bracket fill in from the results.',
  },
  'competition-schedule': {
    title: 'One round at a time',
    body: 'Schedule a round when you’re ready: pick each fixture’s venue and kickoff, or fill them all at once.',
  },
} as const satisfies Record<string, { title: string; body: string }>;

export type FirstVisitHintId = keyof typeof FIRST_VISIT_HINTS;

/** A solid primary tint, not the neutral selected-card surface. Derive it from the current
 * palette so every hint agrees and its contrast does not depend on the card behind it. */
export function hintSurfaceColor(theme: { backgroundElement: string; primary: string }): string {
  return '#' + [1, 3, 5].map(index => Math.round(
    Number.parseInt(theme.backgroundElement.slice(index, index + 2), 16) * 0.88 +
    Number.parseInt(theme.primary.slice(index, index + 2), 16) * 0.12,
  ).toString(16).padStart(2, '0')).join('');
}

/** Adds `id` to the seen list once; the list is small and order is irrelevant. */
export function markHintSeen(seen: readonly string[], id: FirstVisitHintId): string[] {
  return seen.includes(id) ? [...seen] : [...seen, id];
}

export function hintIsDue(seen: readonly string[] | null, id: FirstVisitHintId): boolean {
  // `null` means the store has not answered yet: showing then would flash the hint for someone
  // who dismissed it last week.
  return seen !== null && !seen.includes(id);
}
