import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { createRefreshTracker } from '@/hooks/use-match-refresh';

export function useMatches() {
  const api = useMatchApi();
  const [matches, setMatches] = useState<MatchDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const refreshTracker = useRef(createRefreshTracker());

  const refresh = useCallback(async () => {
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    try {
      const summaries = await api.listMatches();
      const loadedMatches = await Promise.all(summaries.map((match) => api.getMatch(match.id)));
      if (!refreshTracker.current.markLoaded(token)) return;
      setMatches(loadedMatches);
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
      setError(cause instanceof ApiClientError ? cause : new ApiClientError('not_found', 'Could not load matches'));
    } finally {
      if (!refreshTracker.current.isCurrent(token)) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  // Tabs stay mounted while a sign-in or create route sits above them. Re-fetch on focus
  // so returning to Home observes the new cookie or match instead of preserving the old
  // 401/empty result until the application is restarted.
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => refreshTracker.current.invalidate();
  }, [refresh]));
  return { matches, loading, refreshing, error, refresh };
}
