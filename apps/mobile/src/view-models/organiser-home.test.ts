import type { MatchSummary } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import {
  fixtureSections,
  hasAnyFixture,
  HOW_IT_WORKS_UNTIL_MATCHES,
  ORGANISER_STEPS,
  PLAYER_STEPS,
  showsPlayerHowItWorks,
} from './organiser-home';

const now = new Date('2026-09-26T14:00:00.000Z');

async function fixture(id: string, status: MatchSummary['status'], kickoffAt: string): Promise<MatchSummary> {
  const [template] = await createMockApi().listMatches();
  if (!template) throw new Error('the demo has no matches');
  return { ...template, id, status, kickoffAt };
}

describe('the organiser’s fixtures', () => {
  it('puts fixtures waiting on a squad first, then the ones that are on, then results', async () => {
    const waiting = await fixture('waiting', 'draft', '2026-09-29T18:00:00.000Z');
    const on = await fixture('on', 'locked', '2026-09-27T18:00:00.000Z');
    const played = await fixture('played', 'completed', '2026-09-25T18:00:00.000Z');
    const sections = fixtureSections([played, on, waiting], now);
    expect(sections.waiting.map((match) => match.id)).toEqual(['waiting']);
    expect(sections.upcoming.map((match) => match.id)).toEqual(['on']);
    expect(sections.played.map((match) => match.id)).toEqual(['played']);
  });

  it('never lists a waiting fixture as coming up', async () => {
    const sections = fixtureSections([await fixture('draft', 'draft', '2026-09-27T18:00:00.000Z')], now);
    expect(sections.upcoming).toEqual([]);
  });

  it('knows an organiser with nothing yet from one with a fixture', async () => {
    expect(hasAnyFixture(fixtureSections([], now))).toBe(false);
    expect(hasAnyFixture(fixtureSections([await fixture('x', 'filling', '2026-09-27T18:00:00.000Z')], now))).toBe(true);
  });

  it('explains the job in three steps', () => {
    expect(ORGANISER_STEPS.map((step) => step.title)).toEqual(['Arrange', 'Squads say yes', 'Report the score']);
  });
});

describe('Home’s how-it-works (#12)', () => {
  it('shows a new player the three-step loop', () => {
    expect(PLAYER_STEPS.map((step) => step.title)).toEqual(['Call a match', 'Squad says in', 'Turn up']);
    expect(showsPlayerHowItWorks({ matchesPlayed: 0 })).toBe(true);
    expect(showsPlayerHowItWorks(null)).toBe(true);
  });

  it('stops once the player has a few matches behind them', () => {
    expect(showsPlayerHowItWorks({ matchesPlayed: HOW_IT_WORKS_UNTIL_MATCHES - 1 })).toBe(true);
    expect(showsPlayerHowItWorks({ matchesPlayed: HOW_IT_WORKS_UNTIL_MATCHES })).toBe(false);
  });
});
