import { describe, expect, it } from 'vitest';

import {
  createMemoryOgRevealStore,
  createSecureStoreOgRevealStore,
  createWebOgRevealStore,
  OG_REVEAL_SEEN_KEY,
} from './og-reveal-store';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

function throwingStorage() {
  return {
    getItem(): string | null {
      throw new Error('storage disabled');
    },
    setItem(): void {
      throw new Error('storage disabled');
    },
  };
}

function fakeSecureStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    async getItemAsync(key: string) {
      return data[key] ?? null;
    },
    async setItemAsync(key: string, value: string) {
      data[key] = value;
    },
  };
}

describe('createWebOgRevealStore', () => {
  it('reads back exactly what it wrote', async () => {
    const store = createWebOgRevealStore(fakeStorage());

    await store.write('2026-08-24T00:00:00.000Z');

    expect(await store.read()).toBe('2026-08-24T00:00:00.000Z');
  });

  it('reports never-shown as null', async () => {
    const store = createWebOgRevealStore(fakeStorage());

    expect(await store.read()).toBeNull();
  });

  it('preserves a pre-existing value under the namespaced key', async () => {
    const store = createWebOgRevealStore(fakeStorage({ [OG_REVEAL_SEEN_KEY]: '2020-01-01T00:00:00.000Z' }));

    expect(await store.read()).toBe('2020-01-01T00:00:00.000Z');
  });

  it('degrades to null on a store that throws, rather than crashing', async () => {
    const store = createWebOgRevealStore(throwingStorage());

    await expect(store.read()).resolves.toBeNull();
    await expect(store.write('2026-08-24T00:00:00.000Z')).resolves.toBeUndefined();
  });
});

describe('createSecureStoreOgRevealStore', () => {
  it('round-trips through the keychain adapter the same way the web one does', async () => {
    const store = createSecureStoreOgRevealStore(fakeSecureStore());

    await store.write('2026-08-24T00:00:00.000Z');

    expect(await store.read()).toBe('2026-08-24T00:00:00.000Z');
  });

  it('degrades to null when the keychain rejects', async () => {
    const store = createSecureStoreOgRevealStore({
      async getItemAsync() {
        throw new Error('keychain locked');
      },
      async setItemAsync() {
        throw new Error('keychain locked');
      },
    });

    await expect(store.read()).resolves.toBeNull();
    await expect(store.write('2026-08-24T00:00:00.000Z')).resolves.toBeUndefined();
  });
});

describe('createMemoryOgRevealStore', () => {
  it('holds a value for the life of the process', async () => {
    const store = createMemoryOgRevealStore();

    await store.write('2026-08-24T00:00:00.000Z');

    expect(await store.read()).toBe('2026-08-24T00:00:00.000Z');
  });

  it('starts from the given initial value', async () => {
    const store = createMemoryOgRevealStore('2020-01-01T00:00:00.000Z');

    expect(await store.read()).toBe('2020-01-01T00:00:00.000Z');
  });
});
