import { describe, expect, it, vi } from 'vitest';

import {
  createFailingWebStorage,
  createSecureStoreFake,
  createWebStorageFake,
} from '@/test-support/persistence-storage';

import {
  createDefaultThemeStore,
  createMemoryThemeStore,
  createSecureStoreThemeStore,
  createWebThemeStore,
  nextThemePreference,
  isThemePreference,
  resolveThemeMode,
  THEME_PREFERENCE_KEY,
} from './theme-store';

describe('resolveThemeMode', () => {
  it('returns an explicit preference regardless of the system scheme', () => {
    expect(resolveThemeMode('light', 'dark')).toBe('light');
    expect(resolveThemeMode('dark', 'light')).toBe('dark');
  });

  it('follows the system scheme when the preference is "system"', () => {
    expect(resolveThemeMode('system', 'light')).toBe('light');
    expect(resolveThemeMode('system', 'dark')).toBe('dark');
  });

  // The app ships dark by intent; an unknown system answer must not flip someone into
  // a theme they never picked.
  it('falls back to dark when the system scheme is unknown', () => {
    expect(resolveThemeMode('system', null)).toBe('dark');
    expect(resolveThemeMode('system', undefined)).toBe('dark');
  });
});

describe('isThemePreference', () => {
  it('accepts only the three valid values', () => {
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isThemePreference('floodlit')).toBe(false);
    expect(isThemePreference('')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
  });
});

describe('persistence storage failure fakes', () => {
  it('keeps Web Storage read and write failures independently observable', () => {
    const readFailure = createFailingWebStorage({ read: true });
    expect(() => readFailure.getItem('fixture-key')).toThrow('storage read disabled');
    expect(() => readFailure.setItem('fixture-key', 'usable')).not.toThrow();
    expect(readFailure.data['fixture-key']).toBe('usable');

    const writeFailure = createFailingWebStorage({ write: true });
    expect(writeFailure.getItem('fixture-key')).toBeNull();
    expect(() => writeFailure.setItem('fixture-key', 'blocked')).toThrow(
      'storage write disabled',
    );
  });

  it('keeps Secure Store read and write failures independently observable', async () => {
    const readFailure = createSecureStoreFake({}, { read: true });
    await expect(readFailure.getItemAsync('fixture-key')).rejects.toThrow(
      'keychain read unavailable',
    );
    await expect(readFailure.setItemAsync('fixture-key', 'usable')).resolves.toBeUndefined();
    expect(readFailure.data['fixture-key']).toBe('usable');

    const writeFailure = createSecureStoreFake(
      { 'fixture-key': 'readable' },
      { write: true },
    );
    await expect(writeFailure.getItemAsync('fixture-key')).resolves.toBe('readable');
    await expect(writeFailure.setItemAsync('fixture-key', 'blocked')).rejects.toThrow(
      'keychain write unavailable',
    );
  });
});

describe('createWebThemeStore', () => {
  it('round-trips a preference through storage', async () => {
    const storage = createWebStorageFake();
    const store = createWebThemeStore(storage);

    await store.write('light');

    expect(storage.data[THEME_PREFERENCE_KEY]).toBe('light');
    await expect(store.read()).resolves.toBe('light');
  });

  it('returns null when nothing has been stored', async () => {
    await expect(createWebThemeStore(createWebStorageFake()).read()).resolves.toBeNull();
  });

  // A hand-edited or stale key must not reach the palette lookup as a mode.
  it('treats an unrecognised stored value as no preference', async () => {
    const store = createWebThemeStore(createWebStorageFake({ [THEME_PREFERENCE_KEY]: 'neon' }));
    await expect(store.read()).resolves.toBeNull();
  });

  it('degrades to no preference when storage throws', async () => {
    const store = createWebThemeStore(createFailingWebStorage());
    await expect(store.read()).resolves.toBeNull();
    await expect(store.write('dark')).resolves.toBeUndefined();
  });
});

describe('createMemoryThemeStore', () => {
  it('holds a preference for the life of the instance', async () => {
    const store = createMemoryThemeStore();
    await expect(store.read()).resolves.toBeNull();

    await store.write('system');
    await expect(store.read()).resolves.toBe('system');
  });

  it('does not share state between instances', async () => {
    const first = createMemoryThemeStore();
    await first.write('light');

    await expect(createMemoryThemeStore().read()).resolves.toBeNull();
  });
});

describe('nextThemePreference', () => {
  it('cycles dark to light to following the device and back', () => {
    expect(nextThemePreference('dark')).toBe('light');
    expect(nextThemePreference('light')).toBe('system');
    expect(nextThemePreference('system')).toBe('dark');
  });

  // Three presses must land where they started, or the control drifts and someone can
  // never get back to the option they began on.
  it('returns to the starting preference after a full cycle', () => {
    for (const start of ['dark', 'light', 'system'] as const) {
      expect(nextThemePreference(nextThemePreference(nextThemePreference(start)))).toBe(start);
    }
  });

  it('reaches every preference from any starting point', () => {
    const seen = new Set(['dark', nextThemePreference('dark'), nextThemePreference(nextThemePreference('dark'))]);
    expect([...seen].sort()).toEqual(['dark', 'light', 'system']);
  });
});

describe('createSecureStoreThemeStore', () => {
  it('round-trips a preference through the keychain', async () => {
    const secureStore = createSecureStoreFake();
    const store = createSecureStoreThemeStore(secureStore);

    await store.write('light');

    expect(await store.read()).toBe('light');
    // Namespaced, so it cannot collide with the auth session sharing this keychain.
    expect(secureStore.data[THEME_PREFERENCE_KEY]).toBe('light');
  });

  /**
   * **This flag is the entire bug CV-51 fixes.** `ThemeToggle` renders nothing while a store
   * reports `false`, so light mode was built, persisted on web, and invisible on a phone.
   */
  it('reports itself as persistent, which is what makes the toggle appear', () => {
    expect(createSecureStoreThemeStore(createSecureStoreFake()).persists).toBe(true);
  });

  it('degrades to no-preference when the keychain refuses, rather than throwing', async () => {
    const store = createSecureStoreThemeStore(
      createSecureStoreFake({}, { read: true, write: true }),
    );

    expect(await store.read()).toBeNull();
    // A failed write must not interrupt somebody changing a theme.
    await expect(store.write('light')).resolves.toBeUndefined();
  });

  it('ignores a stored value that is not a preference', async () => {
    const secureStore = createSecureStoreFake({ [THEME_PREFERENCE_KEY]: 'chartreuse' });

    expect(await createSecureStoreThemeStore(secureStore).read()).toBeNull();
  });
});

describe('createDefaultThemeStore', () => {
  const noopSecureStore = { async getItemAsync() { return null; }, async setItemAsync() {} };

  /**
   * Web first, and the ordering is load-bearing: `expo-secure-store` imports fine on web and
   * refuses at call time, so preferring it there would swap a working adapter for one that
   * fails on first use — presenting as "the toggle forgot", the exact symptom this removes.
   *
   * `localStorage` is stubbed rather than assumed: this suite runs in node, where it does not
   * exist, and the first version of this test passed a secure store and asserted the web
   * branch that could never have been taken.
   */
  it('prefers web storage when it exists, even if a secure store is offered', async () => {
    const storage = createWebStorageFake();
    vi.stubGlobal('localStorage', storage);
    try {
      const store = createDefaultThemeStore(noopSecureStore);
      await store.write('light');

      expect(store.persists).toBe(true);
      expect(storage.getItem(THEME_PREFERENCE_KEY)).toBe('light');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** Native: no Web Storage, a keychain — the case CV-51 exists for. */
  it('uses the secure store on native, and reports it as persistent', async () => {
    const store = createDefaultThemeStore(noopSecureStore);

    expect(store.persists).toBe(true);
  });

  /**
   * The honest last resort. It reports `persists: false`, so no toggle is offered — which is
   * precisely the state the whole app was stuck in before this change.
   */
  it('falls back to the memory store when neither is available', () => {
    expect(createDefaultThemeStore(null).persists).toBe(false);
    expect(createDefaultThemeStore().persists).toBe(false);
  });
});

describe('store persistence reporting', () => {
  // The toggle hides itself on a store that cannot persist, so these flags are the
  // difference between offering a control and withholding it.
  it('reports web storage as persistent and the memory fallback as not', () => {
    expect(createWebThemeStore(createWebStorageFake()).persists).toBe(true);
    expect(createMemoryThemeStore().persists).toBe(false);
  });

  /**
   * Stated as a set rather than three assertions: the toggle's visibility is decided by this
   * flag alone, so what matters is that exactly one adapter answers `false`.
   */
  it('offers the control on every adapter that survives a restart', () => {
    const persisting = [
      createWebThemeStore(createWebStorageFake()),
      createSecureStoreThemeStore({ async getItemAsync() { return null; }, async setItemAsync() {} }),
    ];
    expect(persisting.every((store) => store.persists)).toBe(true);
    expect(createMemoryThemeStore().persists).toBe(false);
  });
});
