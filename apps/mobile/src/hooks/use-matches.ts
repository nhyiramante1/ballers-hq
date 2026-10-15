import type { MatchDetail, MyProfile, RsvpInput } from '@campus-ball/shared/contract';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { prefetchResultCards } from '@/lib/prefetch-result-cards';
import { createRefreshTracker } from '@/hooks/use-match-refresh';
import {
  requestAutomaticCheckInScan,
  subscribeToAutomaticCheckInCompleted,
} from '@/lib/automatic-check-in-events';

export function useMatches() {
  const api = useMatchApi();
  const [matches, setMatches] = useState<MatchDetail[]>([]);
  const [viewer, setViewer] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Held as `unknown` rather than coerced to an `ApiClientError`. The previous shape
  // rewrote every unexpected failure as `not_found`, which discarded the cause and
  // made the signed-out branch unreachable for it. See `view-models/load-failure.ts`.
  const [error, setError] = useState<unknown>(null);
  const refreshTracker = useRef(createRefreshTracker());

  const refresh = useCallback(async () => {
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    try {
      const [summaries, viewer] = await Promise.all([api.listMatches(), api.me()]);
      const loadedMatches = await Promise.all(summaries.map((match) => api.getMatch(match.id)));
      if (!refreshTracker.current.markLoaded(token)) return;
      setMatches(loadedMatches);
      prefetchResultCards(loadedMatches);
      setViewer(viewer);
      requestAutomaticCheckInScan();
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
      setError(cause);
    } finally {
      if (!refreshTracker.current.isCurrent(token)) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  const setRsvp = useCallback(async (matchId: string, input: RsvpInput) => {
    // A list refresh that began before this write must not put the old answer back on Home.
    refreshTracker.current.invalidate();
    setError(null);
    try {
      const updated = await api.setRsvp(matchId, input);
      setMatches((current) => current.map((match) => match.id === updated.id ? updated : match));
      return updated;
    } catch (cause) {
      setError(cause);
      return null;
    }
  }, [api]);

  // Tabs stay mounted while a sign-in or create route sits above them. Re-fetch on focus
  // so returning to Home observes the new cookie or match instead of preserving the old
  // 401/empty result until the application is restarted.
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => refreshTracker.current.invalidate();
  }, [refresh]));
  useFocusEffect(useCallback(() => subscribeToAutomaticCheckInCompleted(() => { void refresh(); }), [refresh]));
  return { matches, viewer, viewerId: viewer?.id ?? null, loading, refreshing, error, refresh, setRsvp };
}
