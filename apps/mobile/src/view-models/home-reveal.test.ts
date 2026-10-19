import { beforeAll, describe, expect, it } from 'vitest';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { createRevealedMatchApi } from '@/screen-tests/fixtures/revealed-match';
import { HOME_REVEAL_WINDOW_MS, homeRevealMvp, latestHomeReveal, newerMatchHasKickedOff } from './home-reveal';

const now = new Date('2026-10-15T23:00:00Z');
let match: MatchDetail;
beforeAll(async () => { [match] = await createRevealedMatchApi().listMatches(); });

describe('Home reveal window', () => {
  it('demotes at a newer kickoff, not before it, and ignores cancelled/draft/unplayed games', () => {
    const revealed = { ...match, kickoffAt: new Date(now.getTime() - 86400000).toISOString() };
    const newer = { ...match, id: 'newer', status: 'locked' as const, kickoffAt: now.toISOString() };
    expect(newerMatchHasKickedOff([revealed, newer], revealed, new Date(now.getTime() - 1))).toBe(false);
    expect(newerMatchHasKickedOff([revealed, newer], revealed, now)).toBe(true);
    for (const override of [{ status: 'cancelled' as const }, { status: 'draft' as const }, { notPlayedAt: now.toISOString() }, { kickoffAt: 'invalid' }, { kickoffAt: revealed.kickoffAt }]) {
      expect(newerMatchHasKickedOff([revealed, { ...newer, ...override }], revealed, now)).toBe(false);
    }
  });
  it('starts at the persisted actual reveal, not kickoff or an inferred rating deadline', () => {
    const revealed = { ...match, kickoffAt: '2026-01-01T00:00:00Z', ratingsRevealedAt: now.toISOString() };
    expect(latestHomeReveal([revealed], now)).toBe(revealed);
    expect(latestHomeReveal([{ ...revealed, attendanceUnrecorded: true }], now)).toBeNull();
    expect(latestHomeReveal([{ ...revealed, notPlayedAt: now.toISOString() }], now)).toBeNull();
    expect(latestHomeReveal([{ ...revealed, ratingsRevealedAt: null }], now)).toBeNull();
    expect(latestHomeReveal([{ ...revealed, ratingsRevealedAt: undefined }], now)).toBeNull();
    expect(latestHomeReveal([{ ...revealed, ratingsRevealedAt: new Date(now.getTime() + 1).toISOString() }], now)).toBeNull();
  });
  it('expires exactly 48 hours later and rejects invalid or unfinished payloads', () => {
    const revealed = { ...match, ratingsRevealedAt: now.toISOString() };
    expect(latestHomeReveal([revealed], new Date(now.getTime() + HOME_REVEAL_WINDOW_MS - 1))).toBe(revealed);
    expect(latestHomeReveal([revealed], new Date(now.getTime() + HOME_REVEAL_WINDOW_MS))).toBeNull();
    expect(latestHomeReveal([{ ...revealed, ratingsRevealedAt: 'invalid' }], now)).toBeNull();
    expect(latestHomeReveal([{ ...revealed, status: 'live' }], now)).toBeNull();
  });
  it('selects the latest actual reveal and also supports non-players without personal results', () => {
    const older = { ...match, ratingsRevealedAt: new Date(now.getTime() - 1000).toISOString() };
    const latest = { ...older, id: 'latest', ratingReceived: null, mvpResult: null, ratingsRevealedAt: now.toISOString() };
    expect(latestHomeReveal([older, latest], now)).toBe(latest);
  });
  it('lists both awarded squad contests without individual scores', () => {
    const winner = { playerId: 'player', userId: 'user', displayName: 'MVP player', avatarUrl: null };
    const contest = { squad: { ...match.squad, id: 'squad', name: 'Our squad' }, outcome: { status: 'awarded' as const, winners: [winner] } };
    expect(homeRevealMvp({ ...match, mvpResult: { status: 'revealed', contests: [contest, { ...contest, squad: { ...match.squad, id: 'away', name: 'Away squad' } }] } })).toBe('Our squad: MVP player · Away squad: MVP player');
    expect(homeRevealMvp({ ...match, mvpResult: { status: 'pending' } })).toBeNull();
  });
});
