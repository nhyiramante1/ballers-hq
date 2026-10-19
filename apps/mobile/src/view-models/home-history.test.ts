import { describe, expect, it } from 'vitest';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { hasPlayedEvidence, homeHistory } from './home-history';

const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
describe('Home history and participation', () => {
  it('retains all old finished matches and excludes only the featured result', async () => {
    const base = await api.getMatchBySlug('review-squad-completed');
    const matches = Array.from({ length: 26 }, (_, n) => ({ ...base, id: `past-${n}`,
      kickoffAt: new Date(Date.UTC(2024, 0, n + 1)).toISOString(), status: 'settled' as const }));
    const history = homeHistory([...matches, { ...base, id: 'next', status: 'live' }], 'past-25');
    expect(history).toHaveLength(25);
    expect(history[0].id).toBe('past-24');
    expect(history.at(-1)?.id).toBe('past-0');
    expect(homeHistory(matches)).toHaveLength(26);
    expect(matches[0].id).toBe('past-0');
  });
  it('retains called-off games as history without treating RSVP as participation', async () => {
    const base = await api.getMatchBySlug('review-squad-completed');
    // #279 fix 1: `attended` zeroed with `checkedIn`. Both are counted from the roster below, so a
    // "nobody played" fixture that kept the base match's `attended` would describe an impossible
    // match — one attendee in the counts, none on the roster. The assertions are unchanged.
    const absent: MatchDetail = { ...base, status: 'settled', counts: { ...base.counts, confirmed: 2, checkedIn: 0, attended: 0 },
      viewer: { ...base.viewer, attendance: 'no_show', hasCheckedIn: false },
      players: base.players.slice(0, 2).map(p => ({ ...p, checkedInAt: null, attendance: 'no_show' })) };
    expect(hasPlayedEvidence(absent)).toBe(false);
    expect(homeHistory([absent, { ...absent, id: 'called-off', status: 'cancelled' }])).toHaveLength(2);
    expect(hasPlayedEvidence({ ...absent, players: [{ ...absent.players[0], attendance: 'present' }] })).toBe(true);
    expect(hasPlayedEvidence({ ...absent, players: [{ ...absent.players[0], attendance: 'late' }] })).toBe(true);
    expect(hasPlayedEvidence({ ...absent, counts: { ...absent.counts, checkedIn: 1 } })).toBe(true);
    // The summary's way of saying the same thing as an attended row above: a summary has no roster.
    const { players: _roster, ...summary } = absent;
    expect(hasPlayedEvidence(summary)).toBe(false);
    expect(hasPlayedEvidence({ ...summary, counts: { ...summary.counts, attended: 1 } })).toBe(true);
  });
});

it('removes a retained cancelled record from Home and squad history via the shared list source',async()=>{
  const seed=createReviewFixtureState(FIXTURE_ANCHOR),cancelled=seed.matches.find(row=>row.slug==='review-squad-completed');
  if(!cancelled)throw new Error('Missing fixture');
  cancelled.status='cancelled';cancelled.notPlayedAt=null;cancelled.hostId=seed.currentUserId;
  const local=createMockApi(seed);
  expect(homeHistory(await local.listMatches()).some(row=>row.id===cancelled.id)).toBe(true);
  await local.removeFromHistory(cancelled.id);
  const listed=await local.listMatches();
  expect(homeHistory(listed).some(row=>row.id===cancelled.id)).toBe(false);
  expect(listed.filter(row=>row.squad.id===cancelled.squad.id).some(row=>row.id===cancelled.id)).toBe(false);
  expect((await local.getMatch(cancelled.id)).hiddenFromHistoryAt).toBeDefined();
});
