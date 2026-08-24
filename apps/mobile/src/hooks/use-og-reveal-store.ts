import { useRef } from 'react';

import { createDefaultOgRevealStore, type OgRevealStore } from '@/lib/og-reveal-store';
import { nativeSecureStore } from '@/lib/secure-store';

/**
 * One store per component tree, memoized in a ref — same reasoning as `useTourStore`: a
 * re-render must never swap the adapter underneath an in-flight read. Only the check-in
 * screen ever asks, so this gets its own instance rather than a provider built for one
 * consumer.
 */
export function useOgRevealStore(): OgRevealStore {
  const ref = useRef<OgRevealStore | null>(null);
  ref.current ??= createDefaultOgRevealStore(nativeSecureStore());
  return ref.current;
}
