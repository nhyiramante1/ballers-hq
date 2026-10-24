/**
 * #367 — which podium rule a match's reveal used, recorded in its `ratings.revealed` event.
 *
 * Owner, Sat 2026-10-24: a player needs at least three MVP votes to be placed on the podium by
 * voting, and equal votes are broken by day rating. **Future reveals only**: a podium already
 * revealed has been seen and means something to the people on it, so a reveal with no recorded rule
 * keeps the rule it was shown under (`'legacy'`). Kept free of imports so the reveal can record it
 * without loading the podium renderer.
 */
export const PODIUM_VOTE_MINIMUM_RULE = 'vote_minimum_3' as const;
export type PodiumRule = typeof PODIUM_VOTE_MINIMUM_RULE | 'legacy';
export const MIN_PODIUM_VOTES = 3;

/** Reads the rule from a `ratings.revealed` payload; anything else is a reveal from before #367. */
export function recordedPodiumRule(payload: unknown): PodiumRule {
  return typeof payload === 'object' && payload !== null &&
    (payload as { podiumRule?: unknown }).podiumRule === PODIUM_VOTE_MINIMUM_RULE ? PODIUM_VOTE_MINIMUM_RULE : 'legacy';
}
