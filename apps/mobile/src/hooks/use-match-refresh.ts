export type RefreshToken = {
  generation: number;
  initial: boolean;
};

export type RefreshTracker = {
  begin(): RefreshToken;
  isCurrent(token: RefreshToken): boolean;
  markLoaded(token: RefreshToken): boolean;
  invalidate(): void;
};

/**
 * Tracks whether a request is the first load and whether its result is still current.
 *
 * The tracker is deliberately independent of React so both match hooks share exactly the
 * same concurrency rule: a later request wins, and leaving the focused route invalidates
 * work that is still in flight. `markLoaded` changes future requests from blocking loads
 * into quiet refreshes only when the accepted request actually produced data.
 */
export function createRefreshTracker(): RefreshTracker {
  let generation = 0;
  let hasLoaded = false;

  return {
    begin() {
      generation += 1;
      return { generation, initial: !hasLoaded };
    },
    isCurrent(token) {
      return token.generation === generation;
    },
    markLoaded(token) {
      if (token.generation !== generation) return false;
      hasLoaded = true;
      return true;
    },
    invalidate() {
      generation += 1;
    },
  };
}
