import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ backgroundElement: '#243028' }) }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ mode: 'light' }) }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: () => null }));
import { ResultCardPoster } from './result-card-share';
import { resultCardUrl } from '@/lib/share-result-card';
import { resultCardVersion } from '@/view-models/home-result-banner';

describe('result poster client cache boundary', () => {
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
