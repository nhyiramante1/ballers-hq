import { APP_SCHEME, SITE_URL } from '@campus-ball/shared/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createAuthClient: vi.fn(() => ({ useSession: vi.fn() })),
  // Typed with the one option this file asserts on, so `mock.calls[0][0].storage` is reachable
  // without a cast — an untyped `vi.fn(() => …)` infers a zero-argument call signature.
  expoClient: vi.fn((_options: {
    storage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => unknown };
  }) => ({ id: 'expo' })),
  getItem: vi.fn<() => string | null>(() => null),
  setItemAsync: vi.fn(async () => undefined),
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
  setItemAsync: mocks.setItemAsync,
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
    mocks.parseStoredCookie.mockReturnValue('better-auth.session_token=issued');
    await import('./auth-session-provider');

    const storage = mocks.expoClient.mock.calls[0]?.[0]?.storage;
    await storage?.setItem('realballers_cookie', 'issued');

    expect(mocks.deleteItemAsync).toHaveBeenCalledWith('realballers_cookie');
    expect(mocks.setItemAsync).toHaveBeenCalledWith('realballers_cookie', 'issued', {
      keychainAccessible: 'after-first-unlock',
    });
  });

  it('deletes the stored item when Better Auth signs out with an empty cookie jar', async () => {
    await import('./auth-session-provider');
    const storage = mocks.expoClient.mock.calls[0]?.[0]?.storage;

    await storage?.setItem('realballers_cookie', '{}');

    expect(mocks.deleteItemAsync).toHaveBeenCalledWith('realballers_cookie');
    expect(mocks.setItemAsync).not.toHaveBeenCalled();
  });

  it('keeps Better Auth metadata that is not the cookie jar', async () => {
    await import('./auth-session-provider');
    const storage = mocks.expoClient.mock.calls[0]?.[0]?.storage;

    await storage?.setItem('realballers_session_data', '{"user":{"id":"u1"}}');

    expect(mocks.deleteItemAsync).toHaveBeenCalledWith('realballers_session_data');
    expect(mocks.setItemAsync).toHaveBeenCalledWith(
      'realballers_session_data',
      '{"user":{"id":"u1"}}',
      { keychainAccessible: 'after-first-unlock' },
    );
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
