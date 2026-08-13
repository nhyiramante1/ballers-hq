import { describe, expect, it } from 'vitest';

import {
  createMemoryThemeStore,
  createWebThemeStore,
  isThemePreference,
  resolveThemeMode,
  THEME_PREFERENCE_KEY,
  type WebStorageLike,
} from './theme-store';

function fakeStorage(initial: Record<string, string> = {}): WebStorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

function throwingStorage(): WebStorageLike {
  return {
    getItem() {
      throw new Error('storage disabled');
    },
    setItem() {
      throw new Error('storage disabled');
    },
  };
}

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

describe('createWebThemeStore', () => {
  it('round-trips a preference through storage', async () => {
    const storage = fakeStorage();
    const store = createWebThemeStore(storage);

    await store.write('light');

    expect(storage.data[THEME_PREFERENCE_KEY]).toBe('light');
    await expect(store.read()).resolves.toBe('light');
  });

  it('returns null when nothing has been stored', async () => {
    await expect(createWebThemeStore(fakeStorage()).read()).resolves.toBeNull();
  });

  // A hand-edited or stale key must not reach the palette lookup as a mode.
  it('treats an unrecognised stored value as no preference', async () => {
    const store = createWebThemeStore(fakeStorage({ [THEME_PREFERENCE_KEY]: 'neon' }));
    await expect(store.read()).resolves.toBeNull();
  });

  it('degrades to no preference when storage throws', async () => {
    const store = createWebThemeStore(throwingStorage());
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
