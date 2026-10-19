import type { MatchDetail, MatchSummary, MyProfile, RsvpInput } from '@campus-ball/shared/contract';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { prefetchResultCards } from '@/lib/prefetch-result-cards';
import { createRefreshTracker } from '@/hooks/use-match-refresh';
import {
  requestAutomaticCheckInScan,
  subscribeToAutomaticCheckInCompleted,
} from '@/lib/automatic-check-in-events';
import { homeDetailIds } from '@/view-models/home-details';

const NO_DETAILS: ReadonlyMap<string, MatchDetail> = new Map();

export function useMatches() {
  const api = useMatchApi();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  /**
   * **#279 fix 1. Full detail for the few matches Home draws detail for, keyed by id.**
   *
   * Keyed rather than positional so the type says which match carries `players` and
   * `mvpResult`, instead of a summary array with details mixed into it and a cast asserting which.
   * `homeDetailIds` decides what belongs here.
   */
  const [details, setDetails] = useState<ReadonlyMap<string, MatchDetail>>(NO_DETAILS);
  const [viewer, setViewer] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Held as `unknown` rather than coerced to an `ApiClientError`. The previous shape
  // rewrote every unexpected failure as `not_found`, which discarded the cause and
  // made the signed-out branch unreachable for it. See `view-models/load-failure.ts`.
  const [error, setError] = useState<unknown>(null);
  const refreshTracker = useRef(createRefreshTracker());
  const pendingDetails = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    try {
      const [summaries, viewer] = await Promise.all([api.listMatches(), api.me()]);
      /**
       * **#279 fix 1. Details for what Home draws them for, not one per match.**
       *
       * This fetched `getMatch` for **every** summary the list had just returned, all of Recent
       * included, so Home cost `2 + N` requests on first load and again on every refresh. The
       * waste was doubled rather than merely duplicated: `list` builds each summary from
       * `loadDetail` server-side, so the work was done, reduced to a summary, then redone N times
       * over the network.
       *
       * Awaited before anything is shown, as before, so the first paint still has the pitch and
       * the reveal rather than filling them in afterwards.
       */
      const loaded = await Promise.all(homeDetailIds(summaries, new Date()).map((id) => api.getMatch(id)));
      if (!refreshTracker.current.markLoaded(token)) return;
      const held = new Map(loaded.map((detail) => [detail.id, detail]));
      setMatches(summaries);
      setDetails(held);
      // A held detail carries its card stamp; the list stamps one row that Home may not show.
      prefetchResultCards(summaries.map((summary) => held.get(summary.id) ?? summary));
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

  /**
   * **Fetch a detail the screen needs and the last load did not bring.**
   *
   * The load chooses with the clock at load time; the screen chooses with a clock that keeps
   * moving. A reveal that opens between refreshes would otherwise render without the MVP it exists
   * to name. This closes that gap without a full reload, and is a no-op for ids already held or
   * already on their way.
   *
   * A late answer never replaces an entry already held, since whatever is there is at least as
   * fresh — a full load or an RSVP write put it there.
   */
  const ensureDetails = useCallback((ids: readonly (string | null | undefined)[]) => {
    for (const id of ids) {
      if (!id || details.has(id) || pendingDetails.current.has(id)) continue;
      pendingDetails.current.add(id);
      void api.getMatch(id)
        .then((detail) => setDetails((current) => current.has(detail.id)
          ? current
          : new Map(current).set(detail.id, detail)))
        .catch(() => undefined)
        .finally(() => { pendingDetails.current.delete(id); });
    }
  }, [api, details]);

  const setRsvp = useCallback(async (matchId: string, input: RsvpInput) => {
    // A list refresh that began before this write must not put the old answer back on Home.
    refreshTracker.current.invalidate();
    setError(null);
    try {
      const updated = await api.setRsvp(matchId, input);
      setMatches((current) => current.map((match) => match.id === updated.id ? updated : match));
      // The write returns a full detail, so it is the freshest one there is: always keep it.
      // Leaving a held detail behind would keep the pitch on the pre-write roster while the row
      // beside it showed the new answer.
      setDetails((current) => new Map(current).set(updated.id, updated));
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
  return {
    matches,
    details,
    ensureDetails,
    viewer,
    viewerId: viewer?.id ?? null,
    loading,
    refreshing,
    error,
    refresh,
    setRsvp,
  };
}
