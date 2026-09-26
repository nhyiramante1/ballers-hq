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
