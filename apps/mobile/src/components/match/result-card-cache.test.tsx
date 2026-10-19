import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUNDLE_SEQUENCE } from '@/lib/bundle-sequence';
const platform = vi.hoisted(() => ({ OS: 'web' }));
vi.mock('react-native', async importOriginal => {
  const original = await importOriginal<typeof import('react-native')>();
  return { ...original, Platform: { ...original.Platform, get OS() { return platform.OS; } } };
});
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ backgroundElement: '#243028' }) }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ mode: 'light' }) }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: () => null }));
import { ResultCardPoster } from './result-card-share';
import { resultCardUrl } from '@/lib/share-result-card';
import { resultCardVersion } from '@/view-models/home-result-banner';

describe('result poster client cache boundary', () => {
  afterEach(() => { platform.OS = 'web'; vi.restoreAllMocks(); });
  it('identifies native image traffic and leaves web image headers unchanged', () => {
    expect(ResultCardPoster({ slug: 'card' }).props.source.headers).toBeUndefined();
    platform.OS = 'ios';
    expect(ResultCardPoster({ slug: 'card' }).props.source.headers).toMatchObject({
      'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': 'embedded',
    });
  });
  it('persists only a server-versioned image and keeps a fixed quiet box', () => {
    const poster = ResultCardPoster({ slug: 'card', version: 'rp1-current' });
    expect(poster.props.cachePolicy).toBe('memory-disk');
    expect(poster.props.source.uri).toBe(resultCardUrl('card', 'feed', 'light', 'rp1-current'));
    expect(poster.props.recyclingKey).toBe(poster.props.source.uri);
    expect(poster.props.style[0]).toMatchObject({ width: '100%', aspectRatio: 1080 / 1120 });
    expect(poster.props.style[1]).toEqual({ backgroundColor: '#243028' });
  });
  it('does not trust the old partial key or persist an unversioned fallback', () => {
    expect(resultCardVersion({})).toBeUndefined();
    expect(resultCardVersion({ resultCardVersion: 'rp1-current' })).toBe('rp1-current');
    expect(ResultCardPoster({ slug: 'card' }).props.cachePolicy).toBe('none');
  });
});
