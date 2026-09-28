/**
 * Persistence seam for "which first-visit hints has this device already dismissed".
 *
 * Same shape as `tour-store.ts`: no React imports, platform adapters own where the value lives,
 * and every access is wrapped so blocked storage degrades instead of throwing. A failed read
 * re-shows a hint, which is the safe direction for a one-line explanation.
 *
 * Device-scoped rather than account-scoped on purpose: a hint explains a screen, and whoever is
 * holding this phone has now seen that screen explained.
 */
import type { SecureStoreLike } from './secure-store-types';

export const HINTS_SEEN_KEY = 'campus-ball.hints-seen';

export interface HintStore {
  read(): Promise<readonly string[]>;
  write(seen: readonly string[]): Promise<void>;
}

/**
 * Several mounted tabs can dismiss different hints in the same tick. Preserve the order in which
 * those snapshots were accepted, so a slower earlier write cannot finish last and resurrect a
 * later dismissal on the next launch.
 */
export function createSequencedHintStore(inner: HintStore): HintStore {
  let writes: Promise<void> = Promise.resolve();
  return {
    read: () => inner.read(),
    write(seen) {
      const snapshot = [...seen];
      const pending = writes.then(() => inner.write(snapshot));
      writes = pending.catch(() => undefined);
      return pending;
    },
  };
}

function parse(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function createWebHintStore(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}): HintStore {
  return {
    async read() {
      try {
        return parse(storage.getItem(HINTS_SEEN_KEY));
      } catch {
        return [];
      }
    },
    async write(seen) {
      try {
        storage.setItem(HINTS_SEEN_KEY, JSON.stringify(seen));
      } catch {
        // The hint simply shows again next launch.
      }
    },
  };
}

export function createSecureStoreHintStore(secureStore: SecureStoreLike): HintStore {
  return {
    async read() {
      try {
        return parse(await secureStore.getItemAsync(HINTS_SEEN_KEY));
      } catch {
        return [];
      }
    },
    async write(seen) {
      try {
        await secureStore.setItemAsync(HINTS_SEEN_KEY, JSON.stringify(seen));
      } catch {
        // Holds for the session, gone on restart.
      }
    },
  };
}

export function createMemoryHintStore(initial: readonly string[] = []): HintStore {
  let current = [...initial];
  return {
    async read() {
      return current;
    },
    async write(seen) {
      current = [...seen];
    },
  };
}

export function createDefaultHintStore(secureStore?: SecureStoreLike | null): HintStore {
  let selected: HintStore;
  try {
    if (typeof localStorage !== 'undefined') selected = createWebHintStore(localStorage);
    else selected = secureStore ? createSecureStoreHintStore(secureStore) : createMemoryHintStore();
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
    selected = secureStore ? createSecureStoreHintStore(secureStore) : createMemoryHintStore();
  }
  return createSequencedHintStore(selected);
}
