import { useCallback, useEffect, useState } from 'react';

import { createDefaultHintStore, type HintStore } from '@/lib/hint-store';
import { nativeSecureStore } from '@/lib/secure-store';
import { hintIsDue, markHintSeen, type FirstVisitHintId } from '@/view-models/first-visit-hints';

/**
 * One seen-list for the whole app, loaded once. Several screens can be mounted at once (tabs stay
 * alive), so each keeping its own copy would let one screen's dismissal overwrite another's.
 */
let store: HintStore | null = null;
let seen: string[] | null = null;
let loading: Promise<string[]> | null = null;
const listeners = new Set<(next: string[]) => void>();

function hintStore(): HintStore {
  store ??= createDefaultHintStore(nativeSecureStore());
  return store;
}

function load(): Promise<string[]> {
  loading ??= hintStore().read().then((value) => {
    seen = [...value];
    return seen;
  });
  return loading;
}

export function useFirstVisitHint(id: FirstVisitHintId): { visible: boolean; dismiss: () => void } {
  const [current, setCurrent] = useState<string[] | null>(seen);

  useEffect(() => {
    let active = true;
    const listener = (next: string[]) => { if (active) setCurrent(next); };
    listeners.add(listener);
    void load().then(listener);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  const dismiss = useCallback(() => {
    seen = markHintSeen(seen ?? [], id);
    for (const listener of listeners) listener(seen);
    void hintStore().write(seen);
  }, [id]);

  return { visible: hintIsDue(current, id), dismiss };
}
