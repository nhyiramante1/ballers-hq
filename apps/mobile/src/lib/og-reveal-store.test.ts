import { describe, expect, it } from 'vitest';

import {
  createFailingWebStorage,
  createSecureStoreFake,
  createWebStorageFake,
} from '@/test-support/persistence-storage';

import {
  createMemoryOgRevealStore,
  createSecureStoreOgRevealStore,
  createWebOgRevealStore,
  ogRevealSeenKey,
} from './og-reveal-store';

describe('createWebOgRevealStore', () => {
  it('reads back exactly what it wrote', async () => {
    const store = createWebOgRevealStore(createWebStorageFake());

    await store.write('account-one', '2026-08-24T00:00:00.000Z');

    expect(await store.read('account-one')).toBe('2026-08-24T00:00:00.000Z');
    expect(await store.read('account-two')).toBeNull();
  });

  it('reports never-shown as null', async () => {
    const store = createWebOgRevealStore(createWebStorageFake());

    expect(await store.read('account-one')).toBeNull();
  });

  it('preserves a pre-existing value under the namespaced key', async () => {
    const store = createWebOgRevealStore(
      createWebStorageFake({ [ogRevealSeenKey('account-one')]: '2020-01-01T00:00:00.000Z' }),
    );

    expect(await store.read('account-one')).toBe('2020-01-01T00:00:00.000Z');
  });

  it('degrades to null on a store that throws, rather than crashing', async () => {
    const store = createWebOgRevealStore(createFailingWebStorage());

    await expect(store.read('account-one')).resolves.toBeNull();
    await expect(store.write('account-one', '2026-08-24T00:00:00.000Z')).resolves.toBeUndefined();
  });
});

describe('createSecureStoreOgRevealStore', () => {
  it('round-trips through the keychain adapter the same way the web one does', async () => {
    const store = createSecureStoreOgRevealStore(createSecureStoreFake());

    await store.write('account-one', '2026-08-24T00:00:00.000Z');

    expect(await store.read('account-one')).toBe('2026-08-24T00:00:00.000Z');
    expect(await store.read('account-two')).toBeNull();
  });

  it('degrades to null when the keychain rejects', async () => {
    const store = createSecureStoreOgRevealStore(
      createSecureStoreFake({}, { read: true, write: true }),
    );

    await expect(store.read('account-one')).resolves.toBeNull();
    await expect(store.write('account-one', '2026-08-24T00:00:00.000Z')).resolves.toBeUndefined();
  });
});

describe('createMemoryOgRevealStore', () => {
  it('holds a value for the life of the process', async () => {
    const store = createMemoryOgRevealStore();

    await store.write('account-one', '2026-08-24T00:00:00.000Z');

    expect(await store.read('account-one')).toBe('2026-08-24T00:00:00.000Z');
    expect(await store.read('account-two')).toBeNull();
  });

  it('starts from the given initial value', async () => {
    const store = createMemoryOgRevealStore({ 'account-one': '2020-01-01T00:00:00.000Z' });

    expect(await store.read('account-one')).toBe('2020-01-01T00:00:00.000Z');
    expect(await store.read('account-two')).toBeNull();
  });
});
