/**
 * Which squad invitations this device has already announced and the person set aside — Claude OG
 * review of #9. Same shape and failure direction as `tour-store.ts`: a failed read announces again,
 * which is the safe way round for something waiting on an answer.
 */
import { nativeSecureStore } from './secure-store';
import type { SecureStoreLike } from './secure-store-types';

export const DISMISSED_INVITATIONS_KEY = 'campus-ball.invitations-announced';

export interface DismissedInvitationsStore {
  read(): Promise<readonly string[]>;
  write(ids: readonly string[]): Promise<void>;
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

export function createDismissedInvitationsStore(storage: {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}): DismissedInvitationsStore {
  return {
    async read() {
      try {
        return parse(await storage.getItem(DISMISSED_INVITATIONS_KEY));
      } catch {
        return [];
      }
    },
    async write(ids) {
      try {
        await storage.setItem(DISMISSED_INVITATIONS_KEY, JSON.stringify(ids));
      } catch {
        // Announced again next launch.
      }
    },
  };
}

function adapter(secureStore: SecureStoreLike | null) {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
  }
  if (secureStore) {
    return {
      getItem: (key: string) => secureStore.getItemAsync(key),
      setItem: (key: string, value: string) => secureStore.setItemAsync(key, value),
    };
  }
  const memory = new Map<string, string>();
  return { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value); } };
}

let shared: DismissedInvitationsStore | null = null;

export function dismissedInvitationsStore(): DismissedInvitationsStore {
  shared ??= createDismissedInvitationsStore(adapter(nativeSecureStore()));
  return shared;
}
