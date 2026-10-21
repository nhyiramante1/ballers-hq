import type { MatchSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  HOME_RESULT_STRIP_WINDOW_MS,
  canCallNextFromResult,
  latestHomeResult,
  resultHeadline,
  resultEndsAt,
  resultRevealAt,
  resultPending,
  resultScore,
  yourRun,
} from './home-result-banner';

const reveal = new Date('2026-10-10T05:30:00.000Z');

function settled(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    id: 'result',
    slug: 'five-one',
    status: 'settled',
    kickoffAt: '2026-10-09T12:00:00.000Z',
    durationMin: 90,
    squad: { id: 'home', name: 'Riverside FC', crest: null, timezone: 'America/Detroit' },
    awaySquad: { id: 'away', name: 'Eastside United', crest: null, timezone: 'America/Detroit' },
    opponentName: null,
    result: {
      status: 'final', reportClosesAt: reveal.toISOString(), revision: 1, outcome: 'home_win',
      forfeitedSide: null, homeScore: 5, awayScore: 1, reportedAt: reveal.toISOString(),
      challengeClosesAt: reveal.toISOString(), disputeWindowOpen: false, disputedBySide: null,
      forfeitSuggestedFor: [],
    },
    counts: { checkedIn: 12, confirmed: 12, guestsPending: 0, expectedTurnout: 12 },
    viewer: { canManageMatch: false, attendance: 'present' },
    ...overrides,
  } as MatchSummary;
}

describe('Home result selection', () => {
  it('never promotes not-played or attendance-empty matches as results', () => {
    expect(latestHomeResult([settled({ attendanceUnrecorded: true })], false, reveal)).toBeNull();
    expect(latestHomeResult([settled({ notPlayedAt: reveal.toISOString() })], false, reveal)).toBeNull();
  });
  it('starts at full time and keeps the latest played result beyond 72 hours', () => {
    const match = settled();
    const ended = resultEndsAt(match);
    expect(resultRevealAt(match)).toEqual(reveal);
    expect(latestHomeResult([match], true, new Date(ended.getTime() - 1))).toBeNull();
    expect(latestHomeResult([match], true, new Date(ended.getTime() + HOME_RESULT_STRIP_WINDOW_MS))).toBe(match);
    expect(latestHomeResult([match], true, new Date(ended.getTime() + HOME_RESULT_STRIP_WINDOW_MS + 1))).toBe(match);
  });

  it('leads with the most recent finished match, even before its ratings are revealed (owner, 2026-10-14)', () => {
    const yesterday = settled({ id: 'yesterday', kickoffAt: '2026-10-08T12:00:00.000Z' });
    const today = { ...settled({ id: 'today' }), status: 'completed' as const };
    expect(latestHomeResult([yesterday, today], false, new Date('2026-10-09T14:00:00.000Z'))).toBe(today);
  });

  it("counts from a host's early full time, not the scheduled end", () => {
    const endedAt = '2026-10-09T12:50:00.000Z';
    const early = { ...settled({ endedAt }), status: 'completed' as const };
    expect(resultEndsAt(early)).toEqual(new Date(endedAt));
    expect(resultRevealAt(early)).toEqual(new Date('2026-10-10T04:50:00.000Z'));
    expect(latestHomeResult([early], false, new Date('2026-10-09T13:00:00.000Z'))).toBe(early);
  });

  it('honors a stored legacy countdown until the owner backfills it', () => {
    const match = settled({ ratingsRevealAt: '2026-10-10T13:30:00.000Z' });
    expect(resultRevealAt(match)).toEqual(new Date('2026-10-10T13:30:00.000Z'));
  });

  it('keeps the latest settled poster on empty Home and falls back when none is public', () => {
    const older = settled({ id: 'older', kickoffAt: '2026-09-01T12:00:00.000Z' });
    const latest = settled();
    expect(latestHomeResult([older, latest], false, new Date('2027-01-01T00:00:00.000Z'))).toBe(latest);
    expect(latestHomeResult([{ ...latest, status: 'live' }], false, reveal)).toBeNull();
    expect(latestHomeResult([{ ...latest, status: 'cancelled' }], false, reveal)).toBeNull();
  });

  it('shows every settled match, including pending, disputed and single-squad games with no result', () => {
    const latest = settled();
    const pending = { ...latest, result: { ...latest.result!, status: 'pending' as const } };
    const disputed = { ...latest, result: { ...latest.result!, status: 'disputed' as const } };
    const pickup = { ...latest, awaySquad: null, result: null };
    for (const match of [pending, disputed, pickup]) expect(latestHomeResult([match], false, reveal)).toBe(match);
    expect(resultScore(pending)).toBe('5:1');
    expect(resultPending(pending)).toBe(true);
    expect(resultPending(latest)).toBe(false);
    expect(resultScore(disputed)).toBe('Full time');
    expect(resultHeadline(disputed)).toBe('Riverside FC v Eastside United');
    expect(resultHeadline(pickup)).toBe('Riverside FC: ratings are out');
  });

  it('shows Call next one only to a viewer with the server capability', () => {
    expect(canCallNextFromResult(settled())).toBe(false);
    expect(canCallNextFromResult(settled({ viewer: { ...settled().viewer, canManageMatch: true } }))).toBe(true);
  });

  it('writes the score and result headline beside the un-cropped poster', () => {
    const match = settled();
    expect(resultScore(match)).toBe('5:1');
    expect(resultHeadline(match)).toBe('Riverside FC v Eastside United');
  });
});

describe('Your run', () => {
  it('ignores not-played and unrecorded matches instead of breaking or extending a streak', () => {
    const ignored = settled({ notPlayedAt: reveal.toISOString(), viewer: { ...settled().viewer, attendance: 'no_show' } });
    const unrecorded = settled({ attendanceUnrecorded: true });
    expect(yourRun({ matchesPlayed: 1, showRate: 1 }, [ignored, unrecorded, settled()])?.streak).toBe(1);
  });
  it('counts consecutive present or late appearances and keeps the show rate', () => {
    const matches = [
      settled({ id: 'latest', kickoffAt: '2026-10-09T12:00:00.000Z', viewer: { ...settled().viewer, attendance: 'late' } }),
      settled({ id: 'middle', kickoffAt: '2026-10-02T12:00:00.000Z' }),
      settled({ id: 'not-in', kickoffAt: '2026-09-28T12:00:00.000Z', viewer: { ...settled().viewer, attendance: 'unknown' } }),
      settled({ id: 'stop', kickoffAt: '2026-09-25T12:00:00.000Z', viewer: { ...settled().viewer, attendance: 'no_show' } }),
    ];
    expect(yourRun({ matchesPlayed: 17, showRate: 0.82 }, matches)).toEqual({
      streak: 2, headline: '2 in a row', showRate: '82% show rate',
    });
  });
});
