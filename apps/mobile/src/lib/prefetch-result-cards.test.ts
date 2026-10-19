import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchSummary } from '@campus-ball/shared/contract';
const mocks = vi.hoisted(() => ({ prefetch: vi.fn().mockResolvedValue(true), platform: { OS: 'web' } }));
vi.mock('expo-image', () => ({ Image: { prefetch: mocks.prefetch } }));
vi.mock('react-native', () => ({ Platform: mocks.platform }));
import { prefetchResultCards } from './prefetch-result-cards';
import { resultCardUrl } from './share-result-card';
import { BUNDLE_SEQUENCE } from './bundle-sequence';

const match = (slug: string, version?: string, status = 'completed') => ({
  slug, resultCardVersion: version, status, kickoffAt: '2026-10-15T12:00:00Z',
} as MatchSummary);

describe('result poster prefetch', () => {
  beforeEach(() => { mocks.prefetch.mockClear(); mocks.platform.OS = 'web'; });
  it('identifies native image API requests without adding headers on web', () => {
    mocks.platform.OS = 'ios'; prefetchResultCards([match('native-header-check', 'v1')]);
    expect(mocks.prefetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ headers: {
      'X-Client-Capabilities': 'social-platform', 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': 'embedded',
    } }));
  });
  it('prefetches both themes using the server version and memory-disk, once per URL', () => {
    const m = match('prefetch-one', 'rp1-a');
    prefetchResultCards([m, match('old-server'), match('not-finished', 'rp1-b', 'live')]);
    prefetchResultCards([m]);
    expect(mocks.prefetch).toHaveBeenCalledTimes(2);
    expect(mocks.prefetch).toHaveBeenCalledWith(resultCardUrl(m.slug, 'feed', 'light', 'rp1-a'), { cachePolicy: 'memory-disk' });
    prefetchResultCards([match(m.slug, 'rp1-new')]);
    expect(mocks.prefetch).toHaveBeenCalledTimes(4);
  });
  it('does not permanently suppress a failed prefetch', async () => {
    mocks.prefetch.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline'));
    const m = match('prefetch-retry', 'rp1-c');
    prefetchResultCards([m]);
    await new Promise(resolve => setTimeout(resolve, 0));
    prefetchResultCards([m]);
    expect(mocks.prefetch).toHaveBeenCalledTimes(4);
  });
});
