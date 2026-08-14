import { APP_SCHEME, SITE_URL } from '@campus-ball/shared/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createAuthClient: vi.fn(() => ({ useSession: vi.fn() })),
  expoClient: vi.fn(() => ({ id: 'expo' })),
  getItem: vi.fn<() => string | null>(() => null),
  setItem: vi.fn(),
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
vi.mock('expo-secure-store', () => ({ getItem: mocks.getItem, setItem: mocks.setItem }));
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
      storage: expect.objectContaining({ getItem: mocks.getItem, setItem: mocks.setItem }),
    });
    expect(mocks.createAuthClient).toHaveBeenCalledWith(expect.objectContaining({
      baseURL: SITE_URL,
      plugins: [expect.objectContaining({ id: 'expo' })],
    }));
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
});
