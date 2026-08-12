import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

import { buildSharePayload, executeShare, ogCardUrl, publicMatchUrl, shareStatusCopy } from './share-match';

async function match(slug: string) {
  const found = (await createMockApi().listMatches()).find((candidate) => candidate.slug === slug);
  if (!found) throw new Error(`Missing fixture ${slug}`);
  return found;
}

describe('match sharing', () => {
  it('builds canonical public and OG URLs', () => {
    expect(publicMatchUrl('friday-fill')).toBe('https://nhyiramante.com/m/friday-fill');
    expect(ogCardUrl('friday-fill')).toBe('https://nhyiramante.com/api/og/match/friday-fill');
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
