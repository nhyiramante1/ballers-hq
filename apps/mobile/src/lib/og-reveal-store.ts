/**
 * Persistence seam for "which OG-reveal instant has this device already shown" — new brief,
 * 2026-08-24, owner-directed.
 *
 * Same shape as `tour-store.ts` and for the same reasons: no React or React Native imports,
 * so the comparison in `og-reveal.ts` is testable without a renderer, and the platform
 * adapters are the only thing that knows where the value lives. The one difference is the
 * stored value itself — an account-scoped server ISO timestamp (an identity to compare
 * against) rather than a version counter. Account scoping keeps a sign-out/sign-in cycle
 * from making one person's reveal marker stand in for another's.
 */

/** Namespaced so it cannot collide with `tour-store.ts`'s key or anything else on the origin. */
export const OG_REVEAL_SEEN_KEY = 'campus-ball.og-reveal-shown-at';

export interface OgRevealStore {
  /** The revealed-at instant shown for this account on this device, or `null` if never. */
  read(accountId: string): Promise<string | null>;
  write(accountId: string, revealedAt: string): Promise<void>;
}

export function ogRevealSeenKey(accountId: string): string {
  return `${OG_REVEAL_SEEN_KEY}.${accountId}`;
}

/**
 * Every access wrapped, exactly as `tour-store.ts`'s is: Web Storage throws rather than
 * returning null under private browsing, disabled cookies, or an exceeded quota. Degrading to
 * "never shown" on a read failure re-shows the popup once, which is the safe direction for a
 * celebration screen — the alternative failure (treating a read error as "already shown")
 * would silently suppress it forever.
 */
export function createWebOgRevealStore(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}): OgRevealStore {
  return {
    async read(accountId) {
      try {
        return storage.getItem(ogRevealSeenKey(accountId));
      } catch {
        return null;
      }
    },
    async write(accountId, revealedAt) {
      try {
        storage.setItem(ogRevealSeenKey(accountId), revealedAt);
      } catch {
        // The popup will simply re-offer itself next launch. Never worth taking the app down.
      }
    },
  };
}

/** The minimum of `expo-secure-store` this needs — same seam `tour-store.ts` uses. */
import type { SecureStoreLike } from './secure-store-types';

export function createSecureStoreOgRevealStore(secureStore: SecureStoreLike): OgRevealStore {
  return {
    async read(accountId) {
      try {
        return await secureStore.getItemAsync(ogRevealSeenKey(accountId));
      } catch {
        return null;
      }
    },
    async write(accountId, revealedAt) {
      try {
        await secureStore.setItemAsync(ogRevealSeenKey(accountId), revealedAt);
      } catch {
        // Same degrade as the web adapter: holds for the session, gone on restart.
      }
    },
  };
}

/** Session-only fallback — reached only when neither Web Storage nor a keychain exists. */
export function createMemoryOgRevealStore(
  initial: Readonly<Record<string, string>> = {},
): OgRevealStore {
  const current = { ...initial };
  return {
    async read(accountId) {
      return current[accountId] ?? null;
    },
    async write(accountId, revealedAt) {
      current[accountId] = revealedAt;
    },
  };
}

/**
 * Picks an adapter for the current platform — same feature-detection `tour-store.ts` uses,
 * and for the same reason: staying free of `Platform.OS` keeps this module free of React
 * Native imports.
 */
export function createDefaultOgRevealStore(secureStore?: SecureStoreLike | null): OgRevealStore {
  try {
    if (typeof localStorage !== 'undefined') {
      return createWebOgRevealStore(localStorage);
    }
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
  }
  if (secureStore) return createSecureStoreOgRevealStore(secureStore);
  return createMemoryOgRevealStore();
}
