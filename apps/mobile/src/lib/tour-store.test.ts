import { describe, expect, it } from 'vitest';

import {
  createFailingWebStorage,
  createSecureStoreFake,
  createWebStorageFake,
} from '@/test-support/persistence-storage';

import {
  createMemoryTourStore,
  createSecureStoreTourStore,
  createWebTourStore,
  TOUR_SEEN_KEY,
} from './tour-store';

describe('createWebTourStore', () => {
  it('reads back exactly what it wrote', async () => {
    const store = createWebTourStore(createWebStorageFake());

    await store.write(1);

    expect(await store.read()).toBe(1);
  });

  it('reports never-seen as null, not zero', async () => {
    const store = createWebTourStore(createWebStorageFake());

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
    const store = createWebTourStore(createWebStorageFake({ [TOUR_SEEN_KEY]: '1' }));

    expect(await store.read()).toBe(1);
  });

  it('degrades to null on a store that throws, rather than crashing', async () => {
    const store = createWebTourStore(createFailingWebStorage());

    await expect(store.read()).resolves.toBeNull();
    await expect(store.write(1)).resolves.toBeUndefined();
  });

  it('ignores a corrupted stored value rather than propagating NaN', async () => {
    const store = createWebTourStore(createWebStorageFake({ [TOUR_SEEN_KEY]: 'not-a-number' }));

    expect(await store.read()).toBeNull();
  });
});

describe('createSecureStoreTourStore', () => {
  it('round-trips through the keychain adapter the same way the web one does', async () => {
    const store = createSecureStoreTourStore(createSecureStoreFake());

    await store.write(2);

    expect(await store.read()).toBe(2);
  });

  it('degrades to null when the keychain rejects', async () => {
    const store = createSecureStoreTourStore(
      createSecureStoreFake({}, { read: true, write: true }),
    );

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
