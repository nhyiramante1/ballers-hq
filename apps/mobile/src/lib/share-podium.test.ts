import { describe, expect, it, vi } from 'vitest';
import { publicMatchUrl } from '@campus-ball/shared/linking';
import { executePodiumShare, podiumCardUrl } from './share-podium';

describe('tonight podium sharing', () => {
  it('uses the versioned #244 image endpoint', () => {
    const url = new URL(podiumCardUrl('match slug', 'light', 'pv1-new'));
    expect(url.pathname).toBe('/api/og/match/match%20slug/podium');
    expect(url.searchParams.get('theme')).toBe('light');
    expect(url.searchParams.get('v')).toBe('pv1-new');
  });

  it('shares a link without requesting an image before #244 is available', async () => {
    const download = vi.fn();
    const shareFile = vi.fn();
    const shareLink = vi.fn();
    expect(await executePodiumShare('match', 'dark', null, { kind: 'ios', download, shareFile, shareLink })).toBe('link');
    expect(download).not.toHaveBeenCalled();
    expect(shareFile).not.toHaveBeenCalled();
    expect(shareLink).toHaveBeenCalledWith(publicMatchUrl('match'));
  });

  it('downloads the server image and shares only its local file on iOS', async () => {
    const download = vi.fn().mockResolvedValue('file:///cache/podium.png');
    const shareFile = vi.fn();
    const shareLink = vi.fn();
    expect(await executePodiumShare('match', 'dark', 'pv1-new', { kind: 'ios', download, shareFile, shareLink })).toBe('image');
    expect(download).toHaveBeenCalledWith(podiumCardUrl('match', 'dark', 'pv1-new'), 'ballers-podium-pv1-new.png');
    expect(shareFile).toHaveBeenCalledWith('file:///cache/podium.png');
    expect(shareLink).not.toHaveBeenCalled();
  });

  it('falls back to the match link if the image route returns 404 or download fails', async () => {
    const shareFile = vi.fn();
    const shareLink = vi.fn();
    expect(await executePodiumShare('match', 'dark', 'pv1-new', {
      kind: 'ios', download: vi.fn().mockRejectedValue(new Error('404')), shareFile, shareLink,
    })).toBe('link');
    expect(shareFile).not.toHaveBeenCalled();
    expect(shareLink).toHaveBeenCalledWith(publicMatchUrl('match'));
  });

  it('does not reopen a link share sheet when the image share itself fails or is dismissed', async () => {
    const shareLink = vi.fn();
    await expect(executePodiumShare('match', 'dark', 'pv1-new', {
      kind: 'ios', download: vi.fn().mockResolvedValue('file:///card.png'),
      shareFile: vi.fn().mockRejectedValue(new Error('Cancelled')), shareLink,
    })).rejects.toThrow('Cancelled');
    expect(shareLink).not.toHaveBeenCalled();
  });

  it('retains web image-file sharing', async () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    const shareFile = vi.fn();
    const shareLink = vi.fn();
    expect(await executePodiumShare('match', 'light', 'pv1-new', {
      kind: 'web', load: vi.fn().mockResolvedValue(blob), shareFile, shareLink,
    })).toBe('image');
    expect(shareFile).toHaveBeenCalledWith(blob);
    expect(shareLink).not.toHaveBeenCalled();
  });
});
