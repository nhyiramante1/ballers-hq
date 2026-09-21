import type { AcceptSquadMatchInput, AddPlayerInput, ClaimRoleInput, GenerateLineupInput, MatchDetail, ReportMatchResultInput, ReviseMatchResultInput, RsvpInput, SaveLineupInput, SaveSideLineupInput, TransferHostInput, ConvertSquadMatchInput, UpdateMatchDetailsInput, UpdateMatchLineupViewInput } from '@campus-ball/shared/contract';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { subscribeToFocusedMatchRefresh } from '@/hooks/match-notification-refresh';
import { createRefreshTracker } from '@/hooks/use-match-refresh';

export function useMatch(matchId: string) {
  const api = useMatchApi();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState(false);
  // Held as `unknown` rather than coerced to an `ApiClientError`. The previous shape
  // rewrote every unexpected failure as `not_found`, which discarded the cause and
  // made the signed-out branch unreachable for it. See `view-models/load-failure.ts`.
  const [error, setError] = useState<unknown>(null);
  const refreshTracker = useRef(createRefreshTracker());

  const refreshMatch = useCallback(async (source: 'focus' | 'manual' | 'notification') => {
    const token = refreshTracker.current.begin();
    console.info('[match-refresh] started', { matchId, source, generation: token.generation });
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    try {
      const [loadedMatch, viewer] = await Promise.all([api.getMatch(matchId), api.me()]);
      if (!refreshTracker.current.markLoaded(token)) return;
      setMatch(loadedMatch);
      setViewerId(viewer.id);
      console.info('[match-refresh] applied', { matchId, source, generation: token.generation });
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
      setError(cause);
    } finally {
      if (!refreshTracker.current.isCurrent(token)) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, matchId]);

  const refresh = useCallback(() => refreshMatch('manual'), [refreshMatch]);

  // Match screens remain mounted underneath check-in and sign-in routes. Refreshing on
  // focus makes the detail reflect those completed actions when the user comes back;
  // a mount-only effect left the old RSVP/check-in/session state on screen indefinitely.
  useFocusEffect(useCallback(() => {
    void refreshMatch('focus');
    return () => refreshTracker.current.invalidate();
  }, [refreshMatch]));

  useFocusEffect(useCallback(() => {
    const slug = match?.slug;
    if (!slug) return;
    return subscribeToFocusedMatchRefresh({
      slug,
      refresh: () => refreshMatch('notification'),
      onMatched: () => {
        console.info('[match-refresh] notification matched focused screen', { matchId, slug });
      },
    });
  }, [match?.slug, matchId, refreshMatch]));

  const mutate = useCallback(async (operation: () => Promise<MatchDetail>) => {
    // A refresh that began before this write must not overwrite the mutation's result.
    refreshTracker.current.invalidate();
    setRefreshing(false);
    setPending(true);
    setError(null);
    try {
      const updated = await operation();
      setMatch(updated);
      return updated;
    } catch (cause) {
      // Preserved, not relabelled. This read `validation_failed` for anything that was
      // not already a contract error — a code that blames the caller's input for what
      // may have been a network drop or a bug of ours.
      setError(cause);
      return null;
    } finally {
      setPending(false);
    }
  }, []);

  return {
    match,
    viewerId,
    loading,
    refreshing,
    pending,
    error,
    refresh,
    setRsvp: (input: RsvpInput) => mutate(() => api.setRsvp(matchId, input)),
    updateDetails: (input: UpdateMatchDetailsInput) => mutate(() => api.updateMatchDetails(matchId, input)),
    transferHost: (input: TransferHostInput) => mutate(() => api.transferHost(matchId, input)),
    generateLineup: (input: GenerateLineupInput) => mutate(() => api.generateLineup(matchId, input)),
    saveLineup: (input: SaveLineupInput) => mutate(() => api.saveLineup(matchId, input)),
    /** A squad match saves one side: the other squad's lineup may be hidden from this editor. */
    saveSideLineup: (input: SaveSideLineupInput) => mutate(() => api.saveSideLineup(matchId, input)),
    claimRole: (input: ClaimRoleInput) => mutate(() => api.claimRole(matchId, input)),
    releaseRole: (input: ClaimRoleInput) => mutate(() => api.releaseRole(matchId, input)),
    cancelMatch: () => mutate(() => api.cancelMatch(matchId)),
    /**
     * CV-185. The away squad's answer, through `mutate` like every other write — so a refusal
     * (the window closed, somebody else answered first, the squad was suspended) lands in `error`
     * with the server's own reason rather than a message this screen invented.
     */
    acceptInvitation: (input?: AcceptSquadMatchInput) => mutate(() => api.acceptSquadMatch(matchId, input)),
    declineInvitation: () => mutate(() => api.declineSquadMatch(matchId)),
    /**
     * CV-185. The home side's way out of a declined challenge, and the only one that keeps the
     * match: converting restores the sides a squad match did not need, so the team mode has to be
     * chosen rather than assumed.
     */
    convertToInSquad: (input: ConvertSquadMatchInput) => mutate(() => api.convertSquadMatch(matchId, input)),
    setLineupView: (input: UpdateMatchLineupViewInput) => mutate(() => api.updateMatchLineupView(matchId, input)),
    reportMatchResult: (input: ReportMatchResultInput) => mutate(() => api.reportMatchResult(matchId, input)),
    disputeMatchResult: (input: ReviseMatchResultInput) => mutate(() => api.disputeMatchResult(matchId, input)),
    withdrawMatchResultDispute: (input: ReviseMatchResultInput) =>
      mutate(() => api.withdrawMatchResultDispute(matchId, input)),
    approveGuest: (playerId: string) => mutate(() => api.approveGuest(matchId, playerId)),
    rejectGuest: (playerId: string) => mutate(() => api.rejectGuest(matchId, playerId)),
    // CB-30. Same `mutate` wrapper as every other write, so a failure lands in `error`
    // as its own cause rather than being relabelled — the shape CV-28 corrected.
    addPlayer: (input: AddPlayerInput) => mutate(() => api.addPlayer(matchId, input)),
    // CB-33. The exit `addPlayer` shipped without: a host_added row cannot be set to
    // `out` either, because `setRsvp` addresses players by `userId` and theirs is null.
    removePlayer: (playerId: string) => mutate(() => api.removePlayer(matchId, playerId)),
    /**
     * CV-35. The correction path for an automatic no-show, and the only one there is.
     *
     * Through `mutate` like every other write, which matters more here than elsewhere: the
     * server returns the updated `MatchDetail`, so the corrected attendance replaces the
     * mark on screen without a refetch. A vouch that appeared to do nothing would invite a
     * second tap, and `decideVouch` treats an already-resolved attendance as a no-op rather
     * than an error — so the reader would get silence twice.
     */
    vouchForPlayer: (playerId: string) => mutate(() => api.vouchForPlayer(matchId, playerId)),
  };
}
