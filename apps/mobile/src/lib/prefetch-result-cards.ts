import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { clientBuildHeaders } from './client-build';
import type { MatchSummary } from '@campus-ball/shared/contract';
import { resultCardUrl } from './share-result-card';

const prefetched = new Set<string>();

/** Bounded, best effort; prewarm both themes so a later theme switch stays quick. */
export function prefetchResultCards(matches: readonly MatchSummary[]): void {
  // Best effort must never fail the caller: this runs inside the Home and match loads, and a
  // throw here surfaced as "Could not load your matches" on phones (2026-10-15, `toSorted` is
  // missing from Hermes). Plain `sort` on a copy, and a guard around the whole thing.
  try {
    if (typeof Image.prefetch !== 'function') return;
    const recent = [...matches]
      .filter((m) => (m.status === 'completed' || m.status === 'settled') && m.resultCardVersion)
      .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt)).slice(0, 3);
    for (const match of recent) for (const theme of ['dark', 'light'] as const) {
      const url = resultCardUrl(match.slug, 'feed', theme, match.resultCardVersion);
      if (prefetched.has(url)) continue;
      prefetched.add(url);
      if (prefetched.size > 64) prefetched.delete(prefetched.values().next().value!);
      void Image.prefetch(url, { cachePolicy: 'memory-disk',
        ...(Platform.OS === 'web' ? {} : { headers: clientBuildHeaders(undefined, Platform.OS) }),
      }).then((ok) => {
        if (!ok) prefetched.delete(url);
      }).catch(() => prefetched.delete(url));
    }
  } catch {
    // Prefetch is an optimisation only.
  }
}
