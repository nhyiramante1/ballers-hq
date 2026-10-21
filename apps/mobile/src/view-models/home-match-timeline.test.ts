import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { beforeAll, describe, expect, it } from 'vitest';
import { homeMatchTimeline, homeTimelineNeedsRefresh, latestFinishedTimeline } from './home-match-timeline';

const kickoff = '2026-10-16T18:00:00Z';
let base: MatchDetail;
beforeAll(async () => {
  const api = createMockApi();
  const [summary] = await api.listMatches();
  base = await api.getMatch(summary.id);
});
function fixture(status: MatchDetail['status'], viewer: Partial<MatchDetail['viewer']> = {}, extra: Partial<MatchDetail> = {}): MatchDetail {
  return { ...base, kickoffAt: kickoff, durationMin: 60, endedAt: null, ratingsRevealAt: null, ratingsRevealedAt: null,
    lockedAt: ['filling', 'draft', 'cancelled'].includes(status) ? null : '2026-10-16T17:00:00Z',
    status, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' }, ...extra,
    viewer: { ...base.viewer, rsvp: 'in', hasCheckedIn: false, attendance: 'unknown', canCheckIn: false, canRate: false, hasRatedTeammates: false, ...viewer } };
}
const at = (value: string) => new Date(`2026-10-16T${value}:00Z`);
const states = (match: MatchDetail, now = at('17:00')) => homeMatchTimeline(match, now).map(step => step.state);

describe('one five-stage Home lifecycle', () => {
  it('has exactly the requested slots, no separate kickoff', () => {
    expect(homeMatchTimeline(fixture('filling'), at('17:00')).map(step => step.label)).toEqual(['ANSWER', 'LOCK', 'CHECK-IN', 'FULL TIME', 'RATINGS']);
  });
  it('follows unanswered, answered, locked and check-in-open without stale permissions', () => {
    expect(states(fixture('filling', { rsvp: null }))).toEqual(['current', 'upcoming', 'unavailable', 'upcoming', 'upcoming']);
    expect(states(fixture('filling'))).toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming']);
    expect(states(fixture('locked'))).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
    expect(homeMatchTimeline(fixture('locked', { canCheckIn: true }), at('17:00'))[2].detail).toMatch(/^Opens /);
    expect(homeMatchTimeline(fixture('locked'), at('17:30'))[2]).toMatchObject({ detail: 'Open now', state: 'current' });
  });
  it('advances checked-in and live viewers, including late or absent records', () => {
    expect(states(fixture('locked', { hasCheckedIn: true }))).toEqual(['done', 'done', 'done', 'current', 'upcoming']);
    expect(homeMatchTimeline(fixture('live', { attendance: 'late' }), at('18:15'))[2]).toMatchObject({ state: 'done', detail: 'Late arrival' });
    expect(homeMatchTimeline(fixture('completed', { attendance: 'no_show' }), at('19:30'))[2]).toMatchObject({ state: 'missed', detail: 'Absent' });
    expect(homeMatchTimeline(fixture('live', { rsvp: null }), at('18:15'))[0].state).toBe('missed');
  });
  it('closes check-in at actual end plus grace, not a stale canCheckIn flag', () => {
    const match = fixture('completed', { canCheckIn: true }, { endedAt: '2026-10-16T18:20:00Z' });
    expect(homeMatchTimeline(match, at('18:39'))[2].detail).toBe('Open now');
    expect(homeMatchTimeline(match, at('18:40'))[2]).toMatchObject({ state: 'missed', detail: 'Not checked in' });
    expect(homeMatchTimeline(match, at('18:40'))[3]).toMatchObject({ state: 'done' });
  });
  it('keeps ratings current through voting, submission and a late reveal', () => {
    const match = fixture('completed', { hasCheckedIn: true, canRate: true });
    expect(homeMatchTimeline(match, at('19:00'))[4]).toMatchObject({ state: 'current', detail: 'Rate teammates' });
    expect(homeMatchTimeline({ ...match, viewer: { ...match.viewer, hasRatedTeammates: true } }, at('19:00'))[4]).toMatchObject({ state: 'current', detail: expect.stringMatching(/^Rated · reveals /) });
    expect(homeMatchTimeline(fixture('settled'), new Date('2026-10-18T18:00:00Z'))[4]).toMatchObject({ state: 'current', detail: expect.stringMatching(/^Reveals /) });
  });
  it('requires actual reveal evidence, never elapsed scheduled time or settled alone', () => {
    const match = fixture('settled', {}, { ratingsRevealedAt: '2026-10-16T21:00:00Z' });
    expect(homeMatchTimeline(match, at('20:59'))[4].state).toBe('current');
    expect(homeMatchTimeline(match, at('21:00'))[4]).toMatchObject({ state: 'done', detail: 'Revealed' });
    expect(homeMatchTimeline({ ...match, ratingsRevealedAt: undefined, mvpResult: { status: 'revealed', contests: [] } }, at('21:00'))[4].state).toBe('done');
  });
  it.each(['completed', 'settled'] as const)('labels the shared sixteen-hour deadline for %s', status => {
    const match = fixture(status, { canRate: false }, { endedAt: '2026-10-16T20:00:00Z', squad: { ...base.squad, timezone: 'UTC' } });
    expect(homeMatchTimeline(match, new Date('2026-10-17T10:00:00Z'))[4].detail).toBe('Reveals 12:00 PM');
    expect(homeMatchTimeline({ ...match, ratingsRevealAt: '2026-10-17T20:00:00Z' }, new Date('2026-10-17T10:00:00Z'))[4].detail)
      .toBe('Reveals 8:00 PM');
  });
  it('does not complete stages that never happened for cancelled, draft or unplayed matches', () => {
    expect(states(fixture('cancelled', { rsvp: null }))).toEqual(Array(5).fill('unavailable'));
    expect(states(fixture('draft', { rsvp: null }))).toEqual(Array(5).fill('unavailable'));
    expect(homeMatchTimeline(fixture('locked', { rsvp: 'out' }), at('17:45'))[2]).toMatchObject({ state: 'unavailable', detail: 'Not playing' });
    expect(homeMatchTimeline(fixture('completed', {}, { lockedAt: null }), at('19:30'))[1]).toMatchObject({ state: 'unavailable', detail: 'Not locked' });
  });
  it('does not complete full time merely because the scheduled clock elapsed', () => {
    expect(homeMatchTimeline(fixture('live'), at('20:00'))[3].state).toBe('current');
    expect(homeMatchTimeline(fixture('live'), at('20:00'))[4].state).toBe('upcoming');
    expect(homeMatchTimeline(fixture('filling'), at('20:00'))[1].state).toBe('current');
    expect(homeMatchTimeline(fixture('filling'), at('20:00'))[3].state).toBe('upcoming');
  });
});

describe('finished timeline reachability and refresh', () => {
  it('retains completed and revealed matches, bounded from actual reveal', () => {
    const match = fixture('completed', {}, { id: 'finished' });
    const next = fixture('filling', {}, { id: 'next', kickoffAt: '2026-10-18T18:00:00Z' });
    expect(latestFinishedTimeline([next, match], at('19:00'))?.id).toBe('finished');
    const revealed = { ...match, status: 'settled' as const, ratingsRevealedAt: '2026-10-17T20:00:00Z' };
    expect(latestFinishedTimeline([revealed], new Date('2026-10-19T19:59:59Z'))?.id).toBe('finished');
    expect(latestFinishedTimeline([revealed], new Date('2026-10-19T20:00:00Z'))).toBeNull();
    expect(latestFinishedTimeline([fixture('cancelled')], at('19:00'))).toBeNull();
  });
  it('polls lifecycle/reveal changes, not cancelled or archival matches', () => {
    expect(homeTimelineNeedsRefresh([fixture('locked')], at('17:00'))).toBe(true);
    // #309: the reveal wait no longer keeps the network awake.
    expect(homeTimelineNeedsRefresh([fixture('completed')], at('20:00'))).toBe(false);
    expect(homeTimelineNeedsRefresh([fixture('completed')], new Date('2026-10-17T10:50:00Z'))).toBe(true);
    expect(homeTimelineNeedsRefresh([fixture('settled', {}, { ratingsRevealedAt: '2026-10-16T20:00:00Z' })], at('20:00'))).toBe(false);
    expect(homeTimelineNeedsRefresh([fixture('cancelled')], at('20:00'))).toBe(false);
    expect(homeTimelineNeedsRefresh([fixture('completed')], new Date('2026-10-20T20:00:00Z'))).toBe(false);
  });
});


describe('bounded Home network polling', () => {
  const kickoffMs = Date.parse(kickoff);
  it.each([
    [-24 * 60, false], [-121, false], [-120, true], [-119, true], [0, true],
    [60, true], [120, true], [121, false], [24 * 60, false],
  ])('uncompleted match at kickoff %+d minutes polls=%s', (minutes, expected) => {
    expect(homeTimelineNeedsRefresh([fixture('locked')],new Date(kickoffMs + minutes * 60_000))).toBe(expected);
  });
  it('uses a recorded early end for the live tail and expected reveal', () => {
    const early = { endedAt: '2026-10-16T18:20:00Z' };
    expect(homeTimelineNeedsRefresh([fixture('live', {}, early)], at('19:20'))).toBe(true);
    expect(homeTimelineNeedsRefresh([fixture('live', {}, early)], new Date('2026-10-16T19:20:00.001Z'))).toBe(false);
    const finished = fixture('completed', {}, early);
    expect(homeTimelineNeedsRefresh([finished], new Date('2026-10-17T10:10:00Z'))).toBe(true);
    expect(homeTimelineNeedsRefresh([finished], new Date('2026-10-17T11:20:00.001Z'))).toBe(false);
  });
  it.each([
    [1, false], [60, false], [12 * 60, false], [16 * 60 - 11, false],
    [16 * 60 - 10, true], [16 * 60, true], [17 * 60, true], [17 * 60 + 1, false],
  ])('finished match at end %+d minutes polls=%s', (minutes, expected) => {
    expect(homeTimelineNeedsRefresh([fixture('completed')],new Date(kickoffMs + (60 + minutes) * 60_000))).toBe(expected);
  });
  it('stops at actual reveal, even inside the edge, and supports unrevealed settled matches', () => {
    const now = new Date('2026-10-17T11:00:00Z');
    expect(homeTimelineNeedsRefresh([fixture('settled')],now)).toBe(true);
    expect(homeTimelineNeedsRefresh([fixture('settled', {}, {ratingsRevealedAt:now.toISOString()})],now)).toBe(false);
  });
  it('ignores draft and cancelled matches at both network windows', () => {
    for (const status of ['draft','cancelled'] as const) {
      expect(homeTimelineNeedsRefresh([fixture(status)],at('18:00'))).toBe(false);
      expect(homeTimelineNeedsRefresh([fixture(status)],new Date('2026-10-17T19:00:00Z'))).toBe(false);
    }
    expect(homeTimelineNeedsRefresh([],at('18:00'))).toBe(false);
  });
  it('polls for any eligible match even if other matches are far away', () => {
    expect(homeTimelineNeedsRefresh([fixture('filling', {}, {kickoffAt:'2026-11-01T18:00:00Z'}),fixture('live')],at('18:00'))).toBe(true);
  });
});
