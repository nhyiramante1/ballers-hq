import { SITE_URL } from '@campus-ball/shared/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUNDLE_SEQUENCE } from '@/lib/bundle-sequence';

const nativeHeaders = { 'X-Client-Capabilities': 'social-platform', 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': 'embedded' };

const mocks = vi.hoisted(() => ({
  createMockApi: vi.fn(() => ({ kind: 'mock' })),
  createReviewFixtureState: vi.fn((anchor?: Date) => ({ kind: 'state', anchor })),
  createHttpMatchApi: vi.fn(() => ({ kind: 'http' })),
  getAuthCookie: vi.fn(() => null),
  // Mutable so a test can choose the platform. Vitest resolves `react-native` to
  // `react-native-web`, whose `Platform.OS` is `'web'` — so without this the whole file would
  // have been asserting the browser branch while reading as though it described a phone.
  platform: { OS: 'ios' as string },
}));

vi.mock('@campus-ball/shared/mock', () => ({
  createMockApi: mocks.createMockApi,
  createReviewFixtureState: mocks.createReviewFixtureState,
}));
vi.mock('@/lib/http-match-api', () => ({ createHttpMatchApi: mocks.createHttpMatchApi }));
vi.mock('@/providers/auth-session-provider', () => ({
  AuthSessionProvider: ({ children }: { children: unknown }) => children,
  getAuthCookie: mocks.getAuthCookie,
}));
vi.mock('@/providers/experience-mode-provider', () => ({
  useExperienceMode: () => ({ mode: 'real' }),
}));
vi.mock('react-native', () => ({ Platform: mocks.platform }));

describe('mobile match API selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    mocks.platform.OS = 'ios';
    vi.stubGlobal('__DEV__', true);
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_MATCH_API;
  });

  it('keeps the offline mock as the development default', async () => {
    const { configuredApi } = await import('./match-api-provider');

    expect(configuredApi()).toEqual({ kind: 'mock' });
    expect(mocks.createHttpMatchApi).not.toHaveBeenCalled();
  });

  /**
   * CB-29. The fixtures default to a historic anchor so tests keep their determinism, which
   * means the app has to opt into the real clock — and if it stops doing so, mock mode goes
   * back to showing a "next match" that kicked off in 2026. Asserting the anchor is *recent*
   * rather than a fixed value, because pinning a date here would rebuild the rot.
   */
  it('anchors the demo world to the real clock rather than the fixtures default', async () => {
    const before = Date.now();
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createReviewFixtureState).toHaveBeenCalledTimes(1);
    const anchor = mocks.createReviewFixtureState.mock.calls[0]?.[0];
    expect(anchor).toBeInstanceOf(Date);
    expect(anchor?.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('uses the deployed API origin when real mode has no local configuration', async () => {
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    const { configuredApi } = await import('./match-api-provider');

    expect(configuredApi()).toEqual({ kind: 'http' });
    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      getCookie: mocks.getAuthCookie,
      clientBuildHeaders: nativeHeaders,
    });
  });

  it('connects an unauthorized response to the experience boundary', async () => {
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    const onUnauthorized = vi.fn();
    const { configuredApi } = await import('./match-api-provider');

    configuredApi('real', onUnauthorized);

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      getCookie: mocks.getAuthCookie,
      onUnauthorized,
      clientBuildHeaders: nativeHeaders,
    });
  });

  it('honours an explicit API origin in real mode', async () => {
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    process.env.EXPO_PUBLIC_API_URL = 'https://preview.ball.example';
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: 'https://preview.ball.example',
      getCookie: mocks.getAuthCookie,
      clientBuildHeaders: nativeHeaders,
    });
  });

  it('uses HTTP by default outside development unless mock is explicit', async () => {
    vi.stubGlobal('__DEV__', false);
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      getCookie: mocks.getAuthCookie,
      clientBuildHeaders: nativeHeaders,
    });
  });

  /**
   * **Its absence on web is the point, not an omission.** `http-match-api` reads a wired
   * `getCookie` that returns null as "this request went out with no credential", and withholds
   * the sign-out on the 401 that follows — the fix for the owner's build-13 sign-outs, where a
   * keychain unreadable behind a locked phone made every background request anonymous. The
   * browser attaches its own cookie without being asked, so a 401 there really does mean the
   * session ended, and wiring `getCookie` would suppress a sign-out that should happen.
   */
  it('leaves the cookie to the browser on web', async () => {
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    mocks.platform.OS = 'web';
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    // Owner, 2026-10-06: the web build names itself, so the server treats it as current.
    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      clientBuildHeaders: { 'X-Client-Platform': 'web', 'X-Client-Capabilities': 'social-platform' },
    });
  });

  it('always isolates guest mode in the in-memory demo world', async () => {
    vi.stubGlobal('__DEV__', false);
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    const { configuredApi } = await import('./match-api-provider');

    expect(configuredApi('guest')).toEqual({ kind: 'mock' });
    expect(mocks.createHttpMatchApi).not.toHaveBeenCalled();
  });
});

/**
 * CV-181. `configuredApi` reads the build through `@/lib/client-build`, which resolves to the
 * non-native file under the test runner and therefore reports no build at all — so the two cases
 * worth pinning are "a build exists, it is forwarded" and "no build, the option is absent". The
 * number itself can only be proved on a device; see the handoff.
 */
describe('the client build header reaches the API client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.stubGlobal('__DEV__', false);
    mocks.platform.OS = 'ios';
    delete process.env.EXPO_PUBLIC_MATCH_API;
    delete process.env.EXPO_PUBLIC_API_URL;
  });

  it('forwards the build when the binary reports one', async () => {
    vi.doMock('@/lib/client-build', () => ({
      clientBuildHeaders: () => ({ 'X-Client-Build': '19' }),
    }));
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith(
      expect.objectContaining({ clientBuildHeaders: { 'X-Client-Build': '19' } }),
    );
  });

  /** Absent, not empty — an empty object would read as "asked and got nothing". */
  it('passes no build option at all when there is no binary to ask', async () => {
    vi.doMock('@/lib/client-build', () => ({ clientBuildHeaders: () => ({}) }));
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith(
      expect.not.objectContaining({ clientBuildHeaders: expect.anything() }),
    );
  });
});
