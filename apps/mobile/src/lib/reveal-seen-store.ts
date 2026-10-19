import { nativeSecureStore } from './secure-store';

type Storage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
};

// Separate small keys avoid an ever-growing SecureStore value. Hex encoding is injective and
// uses only SecureStore-safe characters, including for non-UUID mock/account identifiers.
export function revealSeenKey(viewerId: string, matchId: string): string {
  const encode = (value: string) => Array.from(value, char => char.codePointAt(0)!.toString(16)).join('-');
  return `campus-ball.reveal-seen.${encode(viewerId)}.${encode(matchId)}`;
}

export function createRevealSeenStore(storage: Storage) {
  const values = new Map<string, boolean>();
  const loads = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of listeners) listener(); };
  return {
    snapshot: (key: string): boolean | null => values.get(key) ?? null,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load(key: string): Promise<void> {
      if (values.has(key)) return Promise.resolve();
      let loading = loads.get(key);
      if (!loading) {
        loading = Promise.resolve().then(() => storage.getItem(key)).then(raw => {
          // A tap while the initial read is in flight must never be overwritten by that read.
          if (!values.has(key)) values.set(key, raw === '1');
        }).catch(() => { if (!values.has(key)) values.set(key, false); }).then(emit);
        loads.set(key, loading);
      }
      return loading;
    },
    markSeen(key: string) {
      if (values.get(key) === true) return;
      values.set(key, true);
      emit();
      // Storage failure keeps the seen state for this session; a restart may announce again.
      void Promise.resolve().then(() => storage.setItem(key, '1')).catch(() => undefined);
    },
  };
}

function defaultStorage(): Storage {
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked browser storage */ }
  const secure = nativeSecureStore();
  if (secure) return { getItem: key => secure.getItemAsync(key), setItem: (key, value) => secure.setItemAsync(key, value) };
  return { getItem: () => null, setItem: () => undefined };
}

let shared: ReturnType<typeof createRevealSeenStore> | undefined;
export function revealSeenStore() { return shared ??= createRevealSeenStore(defaultStorage()); }

export function markRevealSeen(viewerId: string | null, matchId: string) {
  if (viewerId) revealSeenStore().markSeen(revealSeenKey(viewerId, matchId));
}
