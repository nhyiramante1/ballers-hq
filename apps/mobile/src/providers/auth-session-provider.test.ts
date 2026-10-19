import { APP_SCHEME, SITE_URL } from '@campus-ball/shared/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUNDLE_SEQUENCE } from '@/lib/bundle-sequence';

const mocks = vi.hoisted(() => ({
  createAuthClient: vi.fn((_options?: { fetchOptions?: { headers: Record<string, string>; customFetchImpl: typeof fetch } }) => ({ useSession: vi.fn() })),
  // Typed with the one option this file asserts on, so `mock.calls[0][0].storage` is reachable
  // without a cast — an untyped `vi.fn(() => …)` infers a zero-argument call signature.
  expoClient: vi.fn((_options: {
    storage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => unknown };
  }) => ({ id: 'expo' })),
  getItem: vi.fn<() => string | null>(() => null),
  setItem: vi.fn(),
  deleteItemAsync: vi.fn(async () => undefined),
  storedCookie: vi.fn<() => string | null>(() => null),
  parseStoredCookie: vi.fn<(cookie: string) => string>(() => ''),
  storageAdapter: vi.fn(),
  platform: { OS: String('ios') },
}));

mocks.storageAdapter.mockReturnValue({
  getItem: mocks.storedCookie,
  setItem: vi.fn(),
});

vi.mock('better-auth/react', () => ({ createAuthClient: mocks.createAuthClient }));
vi.mock('@better-auth/expo/client', () => ({
  expoClient: mocks.expoClient,
  getCookie: mocks.parseStoredCookie,
  storageAdapter: mocks.storageAdapter,
}));
vi.mock('expo-secure-store', () => ({
  getItem: mocks.getItem,
  setItem: mocks.setItem,
  deleteItemAsync: mocks.deleteItemAsync,
  AFTER_FIRST_UNLOCK: 'after-first-unlock',
}));
vi.mock('react-native', () => ({ Platform: mocks.platform }));

describe('mobile auth session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    delete process.env.EXPO_PUBLIC_API_URL;
    mocks.platform.OS = 'ios';
    mocks.storedCookie.mockReturnValue(null);
    mocks.parseStoredCookie.mockReturnValue('');
  });

  it('identifies native auth traffic and forwards required flags without awaiting update work', async () => {
    await import('./auth-session-provider');
    const { subscribeRequiredUpdate } = await import('@/lib/required-update-signal');
    const { appMutationPending } = await import('@/lib/app-update-safety');
    const options = mocks.createAuthClient.mock.calls[0]?.[0]?.fetchOptions;
    expect(options?.headers).toMatchObject({ 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': 'embedded' });
    const listener = vi.fn(); const stop = subscribeRequiredUpdate(listener);
    const response = new Response(null, { status: 401, headers: { 'X-Update-Required': '1' } });
    vi.stubGlobal('fetch', vi.fn(async () => { expect(appMutationPending()).toBe(true); return response; }));
    try {
      await expect(options!.customFetchImpl('https://ball.example/api/auth/sign-in', { method: 'POST' })).resolves.toBe(response);
      expect(listener).toHaveBeenCalledOnce(); expect(appMutationPending()).toBe(false);
    } finally { stop(); vi.unstubAllGlobals(); }
  });

  it('does not add native bundle identity or handle required flags in web auth', async () => {
    mocks.platform.OS = 'web'; await import('./auth-session-provider');
    const { subscribeRequiredUpdate } = await import('@/lib/required-update-signal');
    const options = mocks.createAuthClient.mock.calls[0]?.[0]?.fetchOptions;
    expect(options?.headers).toEqual({ 'X-Client-Platform': 'web', 'X-Client-Capabilities': 'social-platform' });
    const listener = vi.fn(); const stop = subscribeRequiredUpdate(listener);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { headers: { 'X-Update-Required': '1' } })));
    try {
      await options!.customFetchImpl('https://ball.example/api/auth/get-session'); expect(listener).not.toHaveBeenCalled();
    } finally { stop(); vi.unstubAllGlobals(); }
  });

  it('uses the registered scheme and secure storage for the Expo cookie session', async () => {
    await import('./auth-session-provider');

    expect(mocks.expoClient).toHaveBeenCalledWith({
      scheme: APP_SCHEME,
      storagePrefix: APP_SCHEME,
      storage: expect.objectContaining({
        getItem: expect.any(Function),
        setItem: expect.any(Function),
      }),
    });
    expect(mocks.createAuthClient).toHaveBeenCalledWith(expect.objectContaining({
      baseURL: SITE_URL,
      plugins: [expect.objectContaining({ id: 'expo' })],
    }));
  });

  /**
   * **The build-13 sign-outs.** SecureStore defaults to `WHEN_UNLOCKED`, so the session cookie
   * could not be read while the phone was locked — background work then made unauthenticated
   * requests, and the 401s came back looking exactly like an expired session. The storage handed
   * to Better Auth must therefore write with `AFTER_FIRST_UNLOCK`, and asserting it here is the
   * only place that can: the accessibility is an argument to a call nothing else observes, and
   * getting it wrong is silent until somebody's phone locks.
   */
  it('stores the session cookie so it survives a locked phone', async () => {
    await import('./auth-session-provider');

    const storage = mocks.expoClient.mock.calls[0]?.[0]?.storage;
    await storage?.setItem('realballers_cookie', 'issued');

    expect(mocks.setItem).toHaveBeenCalledWith('realballers_cookie', 'issued', {
      keychainAccessible: 'after-first-unlock',
    });
  });

  /**
   * **#7 review, P1.** Nothing is deleted on the way in: Better Auth's chunk marker and its empty
   * pre-chunk write both go to the base key, and a sign-out's `{}` is read as no session without
   * removing anything. `auth-session-storage.test.ts` proves the chunked round trip end to end.
   */
  it('writes every value as Better Auth sends it, and deletes nothing', async () => {
    await import('./auth-session-provider');
    const storage = mocks.expoClient.mock.calls[0]?.[0]?.storage;

    for (const value of ['', '\u0001ba-chunks:2', '{}']) await storage?.setItem('realballers_cookie', value);

    expect(mocks.setItem.mock.calls.map((call) => call[1])).toEqual(['', '\u0001ba-chunks:2', '{}']);
    expect(mocks.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('honours the configured API origin for local or preview environments', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://preview.ball.example';

    await import('./auth-session-provider');

    expect(mocks.createAuthClient).toHaveBeenCalledWith(
      expect.objectContaining({ baseURL: 'https://preview.ball.example' }),
    );
  });

  it('returns the cookie issued by Better Auth from secure storage', async () => {
    mocks.storedCookie.mockReturnValue('{"better-auth.session_token":{"value":"issued"}}');
    mocks.parseStoredCookie.mockReturnValue('better-auth.session_token=issued');
    const { getAuthCookie } = await import('./auth-session-provider');

    expect(getAuthCookie()).toBe('better-auth.session_token=issued');
    expect(mocks.storedCookie).toHaveBeenCalledWith(`${APP_SCHEME}_cookie`);
  });

  it('leaves cookie attachment to the browser on web', async () => {
    mocks.platform.OS = 'web';
    const { getAuthCookie } = await import('./auth-session-provider');

    expect(getAuthCookie()).toBeNull();
    expect(mocks.storedCookie).not.toHaveBeenCalled();
  });

  it('treats a temporarily unreadable keychain as a session worth waiting for', async () => {
    mocks.storedCookie.mockImplementation(() => { throw new Error('device locked'); });
    const { hasStoredAuthSession } = await import('./auth-session-provider');

    expect(hasStoredAuthSession()).toBe(true);
  });
});
