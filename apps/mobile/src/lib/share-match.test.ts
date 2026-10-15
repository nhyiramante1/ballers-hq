import { SITE_URL } from '@campus-ball/shared/config';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

import { buildSharePayload, canShareMatch, executeShare, ogCardUrl, publicMatchUrl, shareStatusCopy } from './share-match';

async function match(slug: string) {
  const found = (await createMockApi().listMatches()).find((candidate) => candidate.slug === slug);
  if (!found) throw new Error(`Missing fixture ${slug}`);
  return found;
}

describe('match sharing', () => {
  it('builds canonical public and OG URLs', () => {
    // Interpolated from SITE_URL rather than spelling the origin out again. The origin is
    // configuration and moved once already — it was the apex, which serves a portfolio, and
    // is now a subdomain. A literal here is a second copy of that constant, and the copies
    // are what this project keeps getting caught by; what is worth asserting is the path
    // these functions build, not the value they were handed.
    expect(publicMatchUrl('friday-fill')).toBe(`${SITE_URL}/m/friday-fill`);
    expect(ogCardUrl('friday-fill')).toBe(`${SITE_URL}/api/og/match/friday-fill`);
  });

  it('produces absolute links, since these are pasted into other apps', () => {
    // The one thing interpolating SITE_URL cannot catch: a relative path would satisfy the
    // assertions above if the base were dropped, and a relative link in a group chat is
    // simply broken.
    expect(publicMatchUrl('friday-fill').startsWith('https://')).toBe(true);
    expect(ogCardUrl('friday-fill').startsWith('https://')).toBe(true);
  });

  it('uses only contract-backed copy for each shareable status', async () => {
    expect(shareStatusCopy(await match('friday-fill'))).toContain('4 more needed to lock');
    const locked = await match('match-on');
    expect(shareStatusCopy(locked)).toBe(`MATCH IS ON at ${locked.venue.name}.`);
    expect(shareStatusCopy(await match('need-two'))).toContain('2 players needed right now');
  });

  it('does not invent a need count for a locked match at zero needed', async () => {
    expect(buildSharePayload(await match('match-on')).message).not.toContain('0 needed');
  });

  it('falls back to link and text when image sharing is unavailable', async () => {
    const shareText = vi.fn(async () => undefined);
    const result = await executeShare(await match('friday-fill'), {
      shareImage: vi.fn(async () => false),
      shareText,
    });
    expect(result).toBe('text');
    expect(shareText).toHaveBeenCalledWith(expect.objectContaining({ publicUrl: publicMatchUrl('friday-fill') }));
  });
});

/**
 * Owner 2026-08-25: a match could not be shared after kickoff. It used to be a status list that
 * stopped at `filling | locked | at_risk`, so the button vanished the moment a match went `live` —
 * on a game people were still turning up to.
 */
describe('canShareMatch', () => {
  const kickoff = '2026-08-25T18:00:00.000Z';
  const match = (status: string) =>
    ({ status, kickoffAt: kickoff, durationMin: 90 }) as Parameters<typeof canShareMatch>[0];

  it('shares a match that has kicked off but is not over', () => {
    const duringPlay = new Date('2026-08-25T18:45:00.000Z');
    expect(canShareMatch(match('live'), duringPlay)).toBe(true);
    expect(canShareMatch(match('locked'), duringPlay)).toBe(true);
  });

  it('still shares before kickoff', () => {
    const before = new Date('2026-08-25T17:00:00.000Z');
    for (const status of ['filling', 'locked', 'at_risk']) {
      expect(canShareMatch(match(status), before), status).toBe(true);
    }
  });

  it("stops at a host's early full time", () => {
    const ended = { ...match('completed'), endedAt: '2026-08-25T19:00:00.000Z' };
    expect(canShareMatch(ended, new Date('2026-08-25T18:59:59.000Z'))).toBe(true);
    expect(canShareMatch(ended, new Date('2026-08-25T19:00:00.000Z'))).toBe(false);
  });

  /** The scheduled end, which is the same instant check-in and the lineup close at. */
  it('stops exactly at the scheduled end, not at kickoff', () => {
    expect(canShareMatch(match('live'), new Date('2026-08-25T19:29:59.000Z'))).toBe(true);
    expect(canShareMatch(match('live'), new Date('2026-08-25T19:30:00.000Z'))).toBe(false);
  });

  it('never shares a draft or a cancelled match, whatever the clock says', () => {
    const before = new Date('2026-08-25T17:00:00.000Z');
    expect(canShareMatch(match('draft'), before)).toBe(false);
    expect(canShareMatch(match('cancelled'), before)).toBe(false);
  });
});
