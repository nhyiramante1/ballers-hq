import type { SecureStoreLike } from '@/lib/secure-store-types';

export type InspectableWebStorage = {
  data: Record<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/** Fresh, inspectable Web Storage state for persistence-adapter tests. */
export function createWebStorageFake(
  initial: Record<string, string> = {},
): InspectableWebStorage {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/** A Web Storage double whose read and write failures remain independently selectable. */
export function createFailingWebStorage(
  failures: { read?: boolean; write?: boolean } = { read: true, write: true },
): InspectableWebStorage {
  const storage = createWebStorageFake();
  return {
    ...storage,
    getItem(key) {
      if (failures.read) throw new Error('storage read disabled');
      return storage.getItem(key);
    },
    setItem(key, value) {
      if (failures.write) throw new Error('storage write disabled');
      storage.setItem(key, value);
    },
  };
}

export type InspectableSecureStore = SecureStoreLike & { data: Record<string, string> };

/** Fresh async keychain state with independently configurable read and write rejection. */
export function createSecureStoreFake(
  initial: Record<string, string> = {},
  failures: { read?: boolean; write?: boolean } = {},
): InspectableSecureStore {
  const data = { ...initial };
  return {
    data,
    async getItemAsync(key) {
      if (failures.read) throw new Error('keychain read unavailable');
      return data[key] ?? null;
    },
    async setItemAsync(key, value) {
      if (failures.write) throw new Error('keychain write unavailable');
      data[key] = value;
    },
  };
}
