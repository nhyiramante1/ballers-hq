import type { ClaimRoleInput, MatchDetail, RsvpInput, TransferHostInput } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';

export function useMatch(matchId: string) {
  const api = useMatchApi();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedMatch, viewer] = await Promise.all([api.getMatch(matchId), api.me()]);
      setMatch(loadedMatch);
      setViewerId(viewer.id);
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause : new ApiClientError('not_found', 'Could not load match'));
    } finally {
      setLoading(false);
    }
  }, [api, matchId]);

  // Match screens remain mounted underneath check-in and sign-in routes. Refreshing on
  // focus makes the detail reflect those completed actions when the user comes back;
  // a mount-only effect left the old RSVP/check-in/session state on screen indefinitely.
  useFocusEffect(useCallback(() => void refresh(), [refresh]));

  const mutate = useCallback(async (operation: () => Promise<MatchDetail>) => {
    setPending(true);
    setError(null);
    try {
      const updated = await operation();
      setMatch(updated);
      return updated;
    } catch (cause) {
      const apiError = cause instanceof ApiClientError ? cause : new ApiClientError('validation_failed', 'Action failed');
      setError(apiError);
      return null;
    } finally {
      setPending(false);
    }
  }, []);

  return {
    match,
    viewerId,
    loading,
    pending,
    error,
    refresh,
    setRsvp: (input: RsvpInput) => mutate(() => api.setRsvp(matchId, input)),
    transferHost: (input: TransferHostInput) => mutate(() => api.transferHost(matchId, input)),
    claimRole: (input: ClaimRoleInput) => mutate(() => api.claimRole(matchId, input)),
    releaseRole: (input: ClaimRoleInput) => mutate(() => api.releaseRole(matchId, input)),
  };
}
