/**
 * **The session cookie survives Better Auth's chunked storage — #7 review, P1 (found by Codex New).**
 *
 * Better Auth's `storageAdapter` stores a value longer than its per-write limit as `{key}.{n}` chunks
 * and commits it by writing a non-JSON marker to the base key. The launch-path fix had wrapped our
 * SecureStore writes so that anything not parsing as a cookie jar was deleted, which deleted the marker,
 * so a large cookie could never be read back: a signed-out app with a valid session. This runs the
 * **real** adapter and cookie parser over an in-memory SecureStore, so the split, the marker, the
 * reassembly and `getAuthCookie` are all Better Auth's own code, not a mock of it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => {
  // React Native's global, read by modules Better Auth imports; a test run has no bundler to define it.
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  // Better Auth carries its own nested `expo-constants`, which a `vi.mock` of the app's copy does not
  // reach; it only needs Expo's module registry to exist, and finds no native module in it.
  class Stub {}
  (globalThis as { expo?: unknown }).expo = { EventEmitter: Stub, NativeModule: Stub, SharedObject: Stub, SharedRef: Stub, modules: {} };
  return new Map<string, string>();
});

vi.mock('expo-secure-store', () => ({
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value); },
  deleteItemAsync: async (key: string) => { store.delete(key); },
  AFTER_FIRST_UNLOCK: 'after-first-unlock',
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (options: Record<string, unknown>) => options.ios ?? options.default },
  AppState: { addEventListener: () => ({ remove() {} }) },
  NativeModules: {},
}));
vi.mock('expo-constants', () => ({ default: {} }));
vi.mock('expo-linking', () => ({ createURL: (path: string) => path }));
vi.mock('better-auth/react', () => ({ createAuthClient: () => ({}) }));
vi.mock('@better-auth/expo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@better-auth/expo/client')>();
  return { ...actual, expoClient: vi.fn(actual.expoClient) };
});

import { expoClient, storageAdapter } from '@better-auth/expo/client';
import { APP_SCHEME } from '@campus-ball/shared/config';

import { getAuthCookie, hasStoredAuthSession } from './auth-session-provider';

/** The storage our provider handed Better Auth, wrapped the way Better Auth wraps it. */
function betterAuthStorage() {
  const options = vi.mocked(expoClient).mock.calls[0]?.[0] as { storage: Parameters<typeof storageAdapter>[0] };
  return storageAdapter(options.storage);
}

const cookieKey = `${APP_SCHEME}_cookie`;

describe('the session cookie in Better Auth storage', () => {
  beforeEach(() => store.clear());

  it('reads back a cookie large enough to be stored in chunks', async () => {
    const token = 't'.repeat(4000);
    await betterAuthStorage().setItem(cookieKey, JSON.stringify({
      'better-auth.session_token': { value: token, expires: null },
    }));

    // It really was chunked: the base key holds the marker, not the jar.
    expect(store.get(cookieKey)).toMatch(/ba-chunks:\d+$/);
    expect(getAuthCookie()).toBe(`better-auth.session_token=${token}`);
    expect(hasStoredAuthSession()).toBe(true);
  });

  it('reads a sign-out as no session', async () => {
    await betterAuthStorage().setItem(cookieKey, JSON.stringify({
      'better-auth.session_token': { value: 'issued', expires: null },
    }));
    expect(hasStoredAuthSession()).toBe(true);

    await betterAuthStorage().setItem(cookieKey, '{}');

    expect(getAuthCookie()).toBeNull();
    expect(hasStoredAuthSession()).toBe(false);
  });
});
