import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';
import { fullTimeProminence } from './full-time-prominence';

async function liveMatch(): Promise<MatchDetail> {
  const match = await createMockApi(createReviewFixtureState(FIXTURE_ANCHOR)).getMatchBySlug('review-squad-upcoming');
  return { ...match, status: 'locked', endedAt: null, kickoffAt: '2026-10-24T18:00:00.000Z',
    viewer: { ...match.viewer, canEndMatch: true } };
}

describe('Full time prominence', () => {
  it.each([
    ['2026-10-24T17:59:59.999Z', 'standard'],
    ['2026-10-24T19:59:59.999Z', 'standard'],
    ['2026-10-24T20:00:00.000Z', 'prominent'],
    ['2026-10-25T20:00:00.000Z', 'prominent'],
  ] as const)('uses elapsed kickoff time, including the exact boundary (%s)', async (now, expected) => {
    expect(fullTimeProminence(await liveMatch(), new Date(now))).toBe(expected);
  });

  it('does not grant permission from elapsed time', async () => {
    const match = await liveMatch();
    const now = new Date('2026-10-24T21:00:00Z');
    for (const canEndMatch of [false, undefined]) {
      expect(fullTimeProminence({ ...match, viewer: { ...match.viewer, canEndMatch } }, now)).toBe('hidden');
    }
  });

  it('hides ended or terminal matches even with a stale controller capability', async () => {
    const match = await liveMatch();
    const now = new Date('2026-10-24T21:00:00Z');
    expect(fullTimeProminence({ ...match, endedAt: '2026-10-24T19:00:00Z' }, now)).toBe('hidden');
    for (const status of ['completed', 'settled', 'cancelled'] as const) {
      expect(fullTimeProminence({ ...match, status }, now)).toBe('hidden');
    }
  });

  it('does not promote an invalid kickoff', async () => {
    expect(fullTimeProminence({ ...await liveMatch(), kickoffAt: 'invalid' }, new Date())).toBe('standard');
  });
});
