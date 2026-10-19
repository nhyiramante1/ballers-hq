import { describe, expect, it, vi } from 'vitest';

import { clientBuildHeaders, fetchClientBuildPolicy } from './client-build';
import { BUNDLE_SEQUENCE } from './bundle-sequence';

const bundle = { 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': 'embedded' };

describe('fetchClientBuildPolicy', () => {
  it('reads the public policy from the configured API origin', async () => {
    const fetcher = vi.fn(async () => Response.json({
      minimumBuild: 19,
      recommendedBuild: 20,
      appStoreUrl: 'https://apps.apple.com/app/id123',
    }));

    await expect(fetchClientBuildPolicy(fetcher, 'https://ball.example/', 19)).resolves.toEqual({
      minimumBuild: 19,
      recommendedBuild: 20,
      appStoreUrl: 'https://apps.apple.com/app/id123',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://ball.example/api/client-policy',
      { headers: { 'X-Client-Build': '19', 'X-Client-Capabilities': 'social-platform', ...bundle } },
    );
  });

  it('rejects a non-success status or invalid response so the gate can fail open', async () => {
    await expect(fetchClientBuildPolicy(
      vi.fn(async () => new Response(null, { status: 503 })),
      'https://ball.example',
    )).rejects.toThrow('Client policy request failed (503)');
    await expect(fetchClientBuildPolicy(
      vi.fn(async () => Response.json({ minimumBuild: 19 })),
      'https://ball.example',
    )).rejects.toThrow('Client policy response was invalid');
  });
});

describe('clientBuildHeaders', () => {
  it('declares the social-platform capability beside the native build, and nothing on web', () => {
    expect(clientBuildHeaders(20)).toEqual({ 'X-Client-Build': '20', 'X-Client-Capabilities': 'social-platform', ...bundle });
    expect(clientBuildHeaders(null)).toEqual({});
  });

  it('names the web build instead of claiming a native build number', () => {
    expect(clientBuildHeaders(null, 'web')).toEqual({ 'X-Client-Platform': 'web', 'X-Client-Capabilities': 'social-platform' });
    expect(clientBuildHeaders(null, 'ios')).toEqual({ 'X-Client-Capabilities': 'social-platform', ...bundle });
    expect(clientBuildHeaders(20, 'ios')).toEqual({ 'X-Client-Build': '20', 'X-Client-Capabilities': 'social-platform', ...bundle });
    expect(clientBuildHeaders(20, 'web', 'native-id')).toEqual(clientBuildHeaders(null, 'web'));
    expect(clientBuildHeaders(20, 'android', 'running-ota-id')).toMatchObject({ ...bundle, 'X-App-Update-Id': 'running-ota-id' });
    expect(clientBuildHeaders(null, undefined, 'running-ota-id')).toMatchObject({ ...bundle, 'X-App-Update-Id': 'running-ota-id' });
  });
});
