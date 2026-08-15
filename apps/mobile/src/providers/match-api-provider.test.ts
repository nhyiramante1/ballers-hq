import { SITE_URL } from '@campus-ball/shared/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createMockApi: vi.fn(() => ({ kind: 'mock' })),
  createHttpMatchApi: vi.fn(() => ({ kind: 'http' })),
  getAuthCookie: vi.fn(() => null),
}));

vi.mock('@campus-ball/shared/mock', () => ({ createMockApi: mocks.createMockApi }));
vi.mock('@/lib/http-match-api', () => ({ createHttpMatchApi: mocks.createHttpMatchApi }));
vi.mock('@/providers/auth-session-provider', () => ({
  AuthSessionProvider: ({ children }: { children: unknown }) => children,
  getAuthCookie: mocks.getAuthCookie,
}));

describe('mobile match API selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.stubGlobal('__DEV__', true);
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_MATCH_API;
  });

  it('keeps the offline mock as the development default', async () => {
    const { configuredApi } = await import('./match-api-provider');

    expect(configuredApi()).toEqual({ kind: 'mock' });
    expect(mocks.createHttpMatchApi).not.toHaveBeenCalled();
  });

  it('uses the deployed API origin when real mode has no local configuration', async () => {
    process.env.EXPO_PUBLIC_MATCH_API = 'real';
    const { configuredApi } = await import('./match-api-provider');

    expect(configuredApi()).toEqual({ kind: 'http' });
    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      getCookie: mocks.getAuthCookie,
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
    });
  });

  it('uses HTTP by default outside development unless mock is explicit', async () => {
    vi.stubGlobal('__DEV__', false);
    const { configuredApi } = await import('./match-api-provider');

    configuredApi();

    expect(mocks.createHttpMatchApi).toHaveBeenCalledWith({
      baseUrl: SITE_URL,
      getCookie: mocks.getAuthCookie,
    });
  });
});
