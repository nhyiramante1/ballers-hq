import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';

export function useMatches() {
  const api = useMatchApi();
  const [matches, setMatches] = useState<MatchDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summaries = await api.listMatches();
      setMatches(await Promise.all(summaries.map((match) => api.getMatch(match.id))));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause : new ApiClientError('not_found', 'Could not load matches'));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void refresh(), [refresh]);
  return { matches, loading, error, refresh };
}
