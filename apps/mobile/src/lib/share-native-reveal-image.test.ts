import { describe, expect, it, vi } from 'vitest';

const { shareAsync, isAvailableAsync, releaseCapture, captureRef } = vi.hoisted(() => ({
  shareAsync: vi.fn(), isAvailableAsync: vi.fn(), releaseCapture: vi.fn(), captureRef: vi.fn(),
}));
vi.mock('expo-sharing', () => ({ shareAsync, isAvailableAsync }));
vi.mock('react-native-view-shot', () => ({ releaseCapture, captureRef }));

import { shareNativeRevealImage } from './share-native-reveal-image';
import { captureRevealCard } from './capture-reveal-card';

describe('native reveal image sharing', () => {
  it('shares only the captured PNG file and releases the private temporary image', async () => {
    vi.clearAllMocks();
    isAvailableAsync.mockResolvedValue(true);
    shareAsync.mockResolvedValue(undefined);
    await shareNativeRevealImage('file:///private/personal.png');
    expect(shareAsync).toHaveBeenCalledWith('file:///private/personal.png', { mimeType: 'image/png', UTI: 'public.png' });
    expect(releaseCapture).toHaveBeenCalledWith('file:///private/personal.png');
  });
  it('cleans up even when the share sheet fails', async () => {
    vi.clearAllMocks();
    isAvailableAsync.mockResolvedValue(true);
    shareAsync.mockRejectedValue(new Error('Share failed'));
    await expect(shareNativeRevealImage('file:///private/personal.png')).rejects.toThrow('Share failed');
    expect(releaseCapture).toHaveBeenCalledWith('file:///private/personal.png');
  });
  it('captures the app view as a PNG, never a match URL or screenshot of the whole screen', async () => {
    vi.clearAllMocks();
    captureRef.mockResolvedValue('file:///private/podium.png');
    const view = {};
    expect(await captureRevealCard(view)).toBe('file:///private/podium.png');
    expect(captureRef).toHaveBeenCalledWith(view, { format: 'png', quality: 1, result: 'tmpfile', width: 1080 });
  });
});
