import { SITE_URL } from '@campus-ball/shared/config';
import { describe, expect, it, vi } from 'vitest';

import { executeResultCardShare, resultCardUrl } from './share-result-card';

describe('result-card sharing', () => {
  it('uses the same versioned image for the preview and actual native share', async () => {
    const downloadNative = vi.fn().mockResolvedValue('file:///card.png');
    await executeResultCardShare('match', { kind: 'ios', downloadNative, shareNativeFile: vi.fn() }, 'light', 'rp1-new');
    expect(downloadNative).toHaveBeenCalledWith(resultCardUrl('match', 'feed', 'light', 'rp1-new'), 'ballers-hq-match-result.png');
  });
  it('builds stable feed and story URLs', () => {
    expect(resultCardUrl('five-goal-night')).toBe(
      `${SITE_URL}/api/og/match/five-goal-night?format=feed&theme=dark`,
    );
    expect(resultCardUrl('five-goal-night', 'story', 'light')).toBe(
      `${SITE_URL}/api/og/match/five-goal-night?format=story&theme=light`,
    );
  });

  it('downloads and shares the local PNG path on iOS', async () => {
    const downloadNative = vi.fn(async () => 'file:///cache/ballers-hq-five-goal-night-result.png');
    const shareNativeFile = vi.fn(async () => undefined);
    await expect(executeResultCardShare('five-goal-night', {
      kind: 'ios', downloadNative, shareNativeFile,
    })).resolves.toBe('native-file');
    expect(downloadNative).toHaveBeenCalledWith(
      resultCardUrl('five-goal-night'),
      'ballers-hq-five-goal-night-result.png',
    );
    expect(shareNativeFile).toHaveBeenCalledWith('file:///cache/ballers-hq-five-goal-night-result.png');
  });

  it('downloads on web when file sharing is unsupported', async () => {
    const file = new File(['png'], 'result.png', { type: 'image/png' });
    const downloadWebFile = vi.fn();
    await expect(executeResultCardShare('five-goal-night', {
      kind: 'web',
      loadWebFile: vi.fn(async () => file),
      shareWebFile: vi.fn(async () => false),
      downloadWebFile,
    })).resolves.toBe('web-download');
    expect(downloadWebFile).toHaveBeenCalledWith(file);
  });
});
