/**
 * Persistence seam for the feature-walkthrough "seen" flag — CV-102.
 *
 * **Client-owned, not `onboardingVersion`.** `FUTURE_PRODUCT_BRIEF.md`'s own words: *"client-
 * owned, versioned, replayable, and skippable. It does not need server progress for each
 * slide."* The server field gates *setup* (`needsOnboarding`) — reusing it for the tour would
 * make a skip or a replay a network round trip for no reason, and would force a migration for
 * a value nobody but this device needs.
 *
 * Same shape as `theme-store.ts` and the same reason: no React or React Native imports here,
 * so the version comparison is testable without a renderer, and the platform adapters are the
 * only thing that knows where the value lives.
 */

/** Namespaced so it cannot collide with anything else on the web origin. */
export const TOUR_SEEN_KEY = 'campus-ball.tour-seen-version';

export interface TourStore {
  /** The tour version this device has already shown, or `null` if never. */
  read(): Promise<number | null>;
  write(version: number): Promise<void>;
}

/**
 * Every access wrapped, exactly as the theme store's is: Web Storage throws rather than
 * returning null under private browsing, disabled cookies, or an exceeded quota. A tour that
 * degrades to "never seen" on a read failure re-shows once; a tour that failed to degrade would
 * either crash the app or trap someone behind a broken persistence layer. Neither is acceptable
 * for a feature whose entire job is to be skippable and non-blocking.
 */
export function createWebTourStore(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}): TourStore {
  return {
    async read() {
      try {
        const raw = storage.getItem(TOUR_SEEN_KEY);
        const parsed = raw === null ? NaN : Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    async write(version) {
      try {
        storage.setItem(TOUR_SEEN_KEY, String(version));
      } catch {
        // The tour will simply re-offer itself next launch. Never worth taking the app down.
      }
    },
  };
}

/** The minimum of `expo-secure-store` this needs — same seam `theme-store.ts` uses. */
import type { SecureStoreLike } from './secure-store-types';

/**
 * The native adapter. `expo-secure-store` rather than a new dependency, for the same reason
 * CV-51 reused it for the theme preference: it is already installed, already used generically
 * as native key-value storage (nothing about a tour's seen-version is a secret), and using it
 * needs no new install for the owner to approve.
 */
export function createSecureStoreTourStore(secureStore: SecureStoreLike): TourStore {
  return {
    async read() {
      try {
        const raw = await secureStore.getItemAsync(TOUR_SEEN_KEY);
        const parsed = raw === null ? NaN : Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    async write(version) {
      try {
        await secureStore.setItemAsync(TOUR_SEEN_KEY, String(version));
      } catch {
        // Same degrade as the web adapter: holds for the session, gone on restart.
      }
    },
  };
}

/** Session-only fallback — reached only when neither Web Storage nor a keychain exists. */
export function createMemoryTourStore(initial: number | null = null): TourStore {
  let current = initial;
  return {
    async read() {
      return current;
    },
    async write(version) {
      current = version;
    },
  };
}

/**
 * Picks an adapter for the current platform — same feature-detection `theme-store.ts` uses,
 * and for the same reason: staying free of `Platform.OS` keeps this module free of React
 * Native imports.
 */
export function createDefaultTourStore(secureStore?: SecureStoreLike | null): TourStore {
  try {
    if (typeof localStorage !== 'undefined') {
      return createWebTourStore(localStorage);
    }
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
  }
  if (secureStore) return createSecureStoreTourStore(secureStore);
  return createMemoryTourStore();
}
