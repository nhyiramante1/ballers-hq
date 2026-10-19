import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { revealSeenKey, revealSeenStore } from '@/lib/reveal-seen-store';

export function useRevealSeen(viewerId: string | null, matchId: string | null): boolean | null {
  const store = revealSeenStore();
  const key = viewerId && matchId ? revealSeenKey(viewerId, matchId) : null;
  const snapshot = useCallback(() => key ? store.snapshot(key) : null, [key, store]);
  useEffect(() => { if (key) void store.load(key); }, [key, store]);
  return useSyncExternalStore(store.subscribe, snapshot, () => null);
}
