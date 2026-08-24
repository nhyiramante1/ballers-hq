import { useRef } from 'react';

import { createDefaultTourStore, type TourStore } from '@/lib/tour-store';
import { nativeSecureStore } from '@/lib/secure-store';

/**
 * One tour store per component tree, memoized in a ref so a re-render never swaps the
 * adapter underneath an in-flight read — the same reason `ThemePreferenceProvider` holds
 * its store in a ref rather than `useMemo`, which React does not guarantee stable across
 * renders.
 *
 * **No context, unlike the theme preference.** Nothing else in the app needs to know
 * reactively whether the tour has been seen — only `TourRedirect` and this screen ever ask
 * — so each of those two call sites gets its own store instance rather than threading one
 * through a provider that would exist for two consumers.
 */
export function useTourStore(): TourStore {
  const ref = useRef<TourStore | null>(null);
  ref.current ??= createDefaultTourStore(nativeSecureStore());
  return ref.current;
}
