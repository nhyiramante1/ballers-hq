import { describe, expect, it } from 'vitest';

import {
  LIVE_REFRESH_MS,
  createLiveLineupRevisionTracker,
  liveRefreshMs,
  liveUpdateNotice,
  lineupEditingOpen,
  lineupGraceNotice,
} from './live-match';

const KICKOFF = '2026-09-22T18:00:00.000Z';
const match = (over: Partial<{
  kickoffAt: string; durationMin: number; status: string; endedAt: string | null;
}> = {}) => ({
  kickoffAt: KICKOFF, durationMin: 90, status: 'locked', ...over,
});

describe('liveRefreshMs', () => {
  it('extends only controllers with a new-server deadline, never after actual reveal', () => {
    const ended = { ...match({ status: 'completed', endedAt: '2026-09-22T18:42:00Z' }),
      viewer: { canEditLineup: true }, lineup: { controllerEditingClosesAt: '2026-09-23T18:42:00Z' } };
    expect(lineupEditingOpen(ended, new Date('2026-09-22T21:00:00Z'))).toBe(true);
    expect(lineupEditingOpen(ended, new Date('2026-09-23T18:42:00Z'))).toBe(false);
    expect(lineupEditingOpen({ ...ended, viewer: { canEditLineup: false } }, new Date('2026-09-22T21:00:00Z'))).toBe(false);
    expect(lineupEditingOpen({ ...ended, ratingsRevealedAt: '2026-09-22T18:43:00Z' }, new Date('2026-09-22T18:44:00Z'))).toBe(false);
    expect(lineupEditingOpen({ ...ended, lineup: {} }, new Date('2026-09-22T21:00:00Z'))).toBe(false);
    expect(lineupGraceNotice({ ...ended, squad: { timezone: 'UTC' } }, new Date('2026-09-22T21:00:00Z'))).toContain('until ratings reveal');
  });
  it('sits still before kickoff', () => {
    expect(liveRefreshMs(match(), new Date('2026-09-22T17:59:59.000Z'))).toBeNull();
  });

  it('refreshes from kickoff until the scheduled end', () => {
    expect(liveRefreshMs(match(), new Date(KICKOFF))).toBe(LIVE_REFRESH_MS);
    expect(liveRefreshMs(match(), new Date('2026-09-22T19:29:00.000Z'))).toBe(LIVE_REFRESH_MS);
  });

  it('keeps the completed lineup current through grace and stops exactly at its close', () => {
    expect(liveRefreshMs(match({ status: 'completed' }), new Date('2026-09-22T19:49:00.000Z'))).toBe(LIVE_REFRESH_MS);
    expect(lineupEditingOpen(match({ status: 'completed' }), new Date('2026-09-22T19:49:00.000Z'))).toBe(true);
    expect(liveRefreshMs(match(), new Date('2026-09-22T19:50:00.000Z'))).toBeNull();
    expect(lineupEditingOpen(match(), new Date('2026-09-22T19:50:00.000Z'))).toBe(false);
  });

  it('moves lineup grace to the recorded final whistle', () => {
    const ended = { ...match({ status: 'completed', endedAt: '2026-09-22T18:42:00.000Z' }),
      squad: { timezone: 'America/Detroit' } };
    expect(lineupEditingOpen(ended, new Date('2026-09-22T19:01:59.999Z'))).toBe(true);
    expect(lineupEditingOpen(ended, new Date('2026-09-22T19:02:00.000Z'))).toBe(false);
    expect(lineupGraceNotice(ended, new Date('2026-09-22T18:42:00.000Z')))
      .toBe('Lineup stays open until 3:02 PM');
  });

  it('shows a quiet pitch-local deadline only inside the grace window', () => {
    const subject = { ...match(), squad: { timezone: 'America/Detroit' } };
    expect(lineupGraceNotice(subject, new Date('2026-09-22T19:29:59Z'))).toBeNull();
    expect(lineupGraceNotice(subject, new Date('2026-09-22T19:30:00Z')))
      .toBe('Running over? Lineup stays open until 3:50 PM');
    expect(lineupGraceNotice(subject, new Date('2026-09-22T19:50:00Z'))).toBeNull();
  });

  it('never polls a cancelled match', () => {
    expect(liveRefreshMs(match({ status: 'cancelled' }), new Date(KICKOFF))).toBeNull();
  });

  it('treats an unreadable kickoff as nothing to poll for', () => {
    expect(liveRefreshMs(match({ kickoffAt: 'not a date' }), new Date(KICKOFF))).toBeNull();
  });
});

describe('liveUpdateNotice', () => {
  const now = new Date('2026-09-22T18:30:00.000Z');

  it('says nothing when nothing has changed', () => {
    expect(liveUpdateNotice(null, now)).toBeNull();
  });

  it('marks a change that just landed', () => {
    expect(liveUpdateNotice(new Date('2026-09-22T18:29:30.000Z'), now)).toBe('Lineup updated just now');
  });

  it('expires rather than reassuring a reader about an old change', () => {
    expect(liveUpdateNotice(new Date('2026-09-22T18:28:00.000Z'), now)).toBeNull();
  });
});

describe('liveUpdateNotice across a mocked seam', () => {
  it('says nothing when the hook did not supply a timestamp at all', () => {
    expect(liveUpdateNotice(undefined, new Date())).toBeNull();
    expect(liveUpdateNotice(new Date('nonsense'), new Date())).toBeNull();
  });
});

describe('createLiveLineupRevisionTracker', () => {
  it('does not report the viewer own mutation on the next live poll', () => {
    const tracker = createLiveLineupRevisionTracker();

    expect(tracker.observe('focus', 4)).toBe(false);
    expect(tracker.observe('mutation', 5)).toBe(false);
    expect(tracker.observe('live', 5)).toBe(false);
  });

  it('reports a new revision first observed by a live poll', () => {
    const tracker = createLiveLineupRevisionTracker();

    expect(tracker.observe('focus', 4)).toBe(false);
    expect(tracker.observe('live', 5)).toBe(true);
    expect(tracker.observe('live', 5)).toBe(false);
  });
});
