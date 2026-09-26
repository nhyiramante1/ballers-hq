import type { MatchSummary } from '@campus-ball/shared/contract';

import { orderMatches, recentMatches } from '@/view-models/match';

/**
 * **The organiser's Fixtures tab, in the order an organiser acts on it.**
 *
 * In organising mode the server already returns only the fixtures this account runs
 * (`match/service.ts` `list`), so the tab only has to sort them: fixtures still waiting on a squad's
 * answer first (the one thing that needs chasing), then the ones that are on, then recent results.
 */
export type FixtureSections<T extends MatchSummary> = {
  waiting: T[];
  upcoming: T[];
  played: T[];
};

export function fixtureSections<T extends MatchSummary>(matches: T[], now: Date = new Date()): FixtureSections<T> {
  const open = orderMatches(matches);
  return {
    waiting: open.filter((match) => match.status === 'draft'),
    upcoming: open.filter((match) => match.status !== 'draft'),
    played: recentMatches(matches, now),
  };
}

export function hasAnyFixture(sections: FixtureSections<MatchSummary>): boolean {
  return sections.waiting.length + sections.upcoming.length + sections.played.length > 0;
}

export type HowItWorksStep = { title: string; body: string };

/** Three steps, the whole job: the first thing an organiser with nothing yet should see. */
export const ORGANISER_STEPS: readonly HowItWorksStep[] = [
  { title: 'Arrange', body: 'Two squads, a pitch, a time.' },
  { title: 'Squads say yes', body: 'Each squad’s captain accepts.' },
  { title: 'Report the score', body: 'It goes on the record.' },
] as const;

/**
 * **Home with nothing called yet — owner, 2026-09-26 (#12).** *"A basic graphic showing how the app
 * works"* in place of the made-up example match, next to Call for a match. Three steps, the player's
 * whole loop.
 */
export const PLAYER_STEPS: readonly HowItWorksStep[] = [
  { title: 'Call a match', body: 'Pick a pitch and a time.' },
  { title: 'Squad says in', body: 'It’s on once enough are in.' },
  { title: 'Turn up', body: 'Check in at the pitch.' },
] as const;

/** Played this many, you know how it works: the owner's rule is that it must not nag regulars. */
export const HOW_IT_WORKS_UNTIL_MATCHES = 3;

export function showsPlayerHowItWorks(viewer: { matchesPlayed: number } | null): boolean {
  return (viewer?.matchesPlayed ?? 0) < HOW_IT_WORKS_UNTIL_MATCHES;
}
