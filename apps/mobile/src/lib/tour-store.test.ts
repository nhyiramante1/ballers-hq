import { describe, expect, it } from 'vitest';

import {
  createMemoryTourStore,
  createSecureStoreTourStore,
  createWebTourStore,
  TOUR_SEEN_KEY,
} from './tour-store';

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

describe('createWebTourStore', () => {
  it('reads back exactly what it wrote', async () => {
    const store = createWebTourStore(fakeStorage());

    await store.write(1);

    expect(await store.read()).toBe(1);
  });

  it('reports never-seen as null, not zero', async () => {
    const store = createWebTourStore(fakeStorage());

    expect(await store.read()).toBeNull();
  });

  /**
   * **The property that makes a bumped version re-show — the dispatch's own acceptance test.**
   * A device that saw version 1 must read back exactly 1, so `needsTour(1)` can correctly
   * compare it against a later `CURRENT_TOUR_VERSION` and decide to re-show. A store that
   * dropped or clamped the version would make every future card addition invisible to anyone
   * who already saw an earlier tour, which is silent and permanent — nobody would notice a
   * carousel that never shows again.
   */
  it('preserves the version across a read, not just presence', async () => {
    const store = createWebTourStore(fakeStorage({ [TOUR_SEEN_KEY]: '1' }));

    expect(await store.read()).toBe(1);
  });

  it('degrades to null on a store that throws, rather than crashing', async () => {
    const store = createWebTourStore(throwingStorage());

    await expect(store.read()).resolves.toBeNull();
    await expect(store.write(1)).resolves.toBeUndefined();
  });

  it('ignores a corrupted stored value rather than propagating NaN', async () => {
    const store = createWebTourStore(fakeStorage({ [TOUR_SEEN_KEY]: 'not-a-number' }));

    expect(await store.read()).toBeNull();
  });
});

describe('createSecureStoreTourStore', () => {
  it('round-trips through the keychain adapter the same way the web one does', async () => {
    const store = createSecureStoreTourStore(fakeSecureStore());

    await store.write(2);

    expect(await store.read()).toBe(2);
  });

  it('degrades to null when the keychain rejects', async () => {
    const store = createSecureStoreTourStore({
      async getItemAsync() {
        throw new Error('keychain locked');
      },
      async setItemAsync() {
        throw new Error('keychain locked');
      },
    });

    await expect(store.read()).resolves.toBeNull();
    await expect(store.write(1)).resolves.toBeUndefined();
  });
});

describe('createMemoryTourStore', () => {
  it('holds a value for the life of the process', async () => {
    const store = createMemoryTourStore();

    await store.write(1);

    expect(await store.read()).toBe(1);
  });

  it('starts from the given initial value', async () => {
    const store = createMemoryTourStore(3);

    expect(await store.read()).toBe(3);
  });
});
