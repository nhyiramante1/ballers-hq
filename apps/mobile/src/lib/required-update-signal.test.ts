import { describe, expect, it, vi } from 'vitest';
import { observeRequiredUpdate, subscribeRequiredUpdate } from './required-update-signal';
import { createHttpMatchApi } from './http-match-api';
import { clientBuildHeaders, fetchClientBuildPolicy } from './client-build';
import { BUNDLE_SEQUENCE } from './bundle-sequence';

describe('API response required-update signal', () => {
  it('buffers one signal before runtime mount and unsubscribes safely', () => {
    observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': '1' } }));
    observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': '1' } }));
    const listener = vi.fn(); const stop = subscribeRequiredUpdate(listener);
    expect(listener).toHaveBeenCalledOnce();
    observeRequiredUpdate(new Response(null));
    observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': 'true' } }));
    expect(listener).toHaveBeenCalledOnce(); stop();
    const second = vi.fn(); subscribeRequiredUpdate(second)(); expect(second).not.toHaveBeenCalled();
  });
  it('observes flagged errors without changing normal API errors and leaves web traffic alone', async () => {
    const listener = vi.fn(); const stop = subscribeRequiredUpdate(listener);
    try {
      const fetcher = vi.fn(async () => Response.json({ error: 'unauthorized', message: 'Sign in' }, { status: 401, headers: { 'X-Update-Required': '1' } }));
      const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher, clientBuildHeaders: clientBuildHeaders(20, 'ios', 'ota-id') });
      await expect(api.me()).rejects.toThrow('Sign in');
      expect(listener).toHaveBeenCalledOnce();
      expect(fetcher).toHaveBeenCalledWith('https://ball.example/api/me', expect.objectContaining({ headers: expect.objectContaining({ 'X-App-Update-Id': 'ota-id', 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE) }) }));
      const web = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher, clientBuildHeaders: clientBuildHeaders(null, 'web') });
      await expect(web.me()).rejects.toThrow('Sign in'); expect(listener).toHaveBeenCalledOnce();
    } finally { stop(); }
  });
  it('observes public native policy responses too', async () => {
    const listener = vi.fn(); const stop = subscribeRequiredUpdate(listener);
    try {
      await fetchClientBuildPolicy(async () => Response.json({ minimumBuild: 0, recommendedBuild: 0, appStoreUrl: null }, { headers: { 'X-Update-Required': '1' } }), 'https://ball.example', 20);
      expect(listener).toHaveBeenCalledOnce();
    } finally { stop(); }
  });
});
