import { beforeAll, describe, expect, it } from 'vitest';
import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { createRevealedMatchApi } from '@/screen-tests/fixtures/revealed-match';
import { insufficientRevealCopy, matchPodiumVersion, matchRevealAvailable, personalRevealData } from './match-reveal';

let match: MatchDetail;
let profile: MyProfile;
beforeAll(async () => {
  const api = createRevealedMatchApi();
  [match] = await api.listMatches();
  profile = await api.me();
});

describe('real-match reveal data', () => {
  it('requires a finished, actually revealed result, never just the scheduled clock', () => {
    expect(matchRevealAvailable({ ...match, attendanceUnrecorded: true })).toBe(false);
    expect(matchRevealAvailable({ ...match, notPlayedAt: new Date().toISOString() })).toBe(false);
    expect(matchRevealAvailable(match)).toBe(true);
    expect(matchRevealAvailable({ ...match, status: 'live' })).toBe(false);
    expect(matchRevealAvailable({ ...match, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' } })).toBe(false);
  });
  it('uses the actual match header, own profile, revealed average and current rating', () => {
    const actual = { ...match, title: 'Real match', ratingReceived: { status: 'revealed' as const, averageStars: 4.1, raterNames: ['A', 'B', 'C'] } };
    const data = personalRevealData(actual, profile.id, { ...profile, displayName: 'Actual player', nickname: 'ACTUAL', rating: 82, jerseyNo: 17 });
    expect(data).toMatchObject({ displayName: 'Actual player', nickname: 'ACTUAL', jerseyNo: 17, day: 8.2, current: 82, header: { title: 'Real match' } });
    expect(data).not.toHaveProperty('raterNames');
  });
  it('never shows a personal score or identity list below quorum or before reveal', () => {
    expect(personalRevealData({ ...match, ratingReceived: { status: 'not_enough' } }, profile.id, profile)).toBeNull();
    expect(personalRevealData({ ...match, ratingReceived: { status: 'pending' } }, profile.id, profile)).toBeNull();
    expect(personalRevealData({ ...match, ratingReceived: { status: 'revealed', averageStars: 4, raterNames: ['A', 'B'] } }, profile.id, profile)).toBeNull();
  });
  it('does not assume a server podium image exists on older payloads', () => {
    expect(matchPodiumVersion(match)).toBeNull();
    expect(matchPodiumVersion({ ...match, podiumCardVersion: 'pv1-test' } as MatchDetail)).toBe('pv1-test');
  });
  it('does not use a previous viewer profile or show personal data without a viewer', () => {
    expect(personalRevealData(match, null, profile)).toBeNull();
    const data = personalRevealData(match, profile.id, { ...profile, id: 'another-viewer', displayName: 'Wrong player', nickname: 'WRONG' });
    expect(data?.displayName).not.toBe('Wrong player');
    expect(data?.nickname).toBeNull();
  });
  it('has the requested insufficient-raters copy without listing their names', () => {
    expect(insufficientRevealCopy({ ...match, viewer: { ...match.viewer, ratingsReceivedCount: 2 } })).toBe('Not enough teammates rated you this time (2 of 3 needed)');
  });
});
