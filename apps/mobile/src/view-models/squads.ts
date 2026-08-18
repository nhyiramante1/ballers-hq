import type { Squad, SquadSearchResult } from '@campus-ball/shared/contract';
import { normalizeSquadHandle } from '@campus-ball/shared/squad';

/**
 * The rules behind the squad surface, kept out of the screen so they can be tested at all.
 *
 * No mobile screen is rendered by any test in this repository — CV-56 — so anything decided
 * inside a component is decided unverifiably. These are the decisions worth pinning: whether a
 * name can be submitted, and whether a search result is somewhere you can already go.
 */

/** A search result, plus the one thing search cannot tell you: whether you are already in it. */
export type SquadSearchRow = SquadSearchResult & { joined: boolean };

/**
 * Marks the squads you already belong to, so the surface offers "Open" rather than "Join".
 *
 * **Search is global by design** — `squadSearchResultSchema`'s own docblock says a stranger sees
 * every squad — so your own squads come back in results like anybody else's. Offering to join
 * one you are already in would fail server-side with `already_a_member`, and an error is a poor
 * way to learn something the client already knew.
 */
export function markJoined(
  results: readonly SquadSearchResult[],
  mine: readonly Squad[],
): SquadSearchRow[] {
  const joined = new Set(mine.map((squad) => squad.id));
  return results.map((result) => ({ ...result, joined: joined.has(result.id) }));
}

/**
 * Why a squad name cannot be submitted, or `null` when it can.
 *
 * **Every rule here is the server's, restated only where the server would refuse.** The bounds
 * are `createSquadInput`'s (`min(2).max(40)`) and the empty-handle case is `createSquad`'s. This
 * is not a second opinion about what a valid name is — CV-49 is what happens when a client
 * grows its own copy of a rule — it exists so somebody typing gets an answer before a round
 * trip, and the wording matches so the two cannot contradict each other on screen.
 *
 * **The handle check is the one that is not obvious.** `normalizeSquadHandle` is deliberately
 * lossy and ASCII-only, so a name written in another script normalises to an empty handle and
 * the server refuses it. Saying that here is the difference between "that name has no letters or
 * numbers in it" arriving before you press the button rather than after.
 */
export function squadNameRefusal(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Give the squad a name of at least two characters.';
  if (trimmed.length > 40) return 'That name is longer than 40 characters.';
  if (normalizeSquadHandle(trimmed) === '') {
    return 'That name has no letters or numbers in it.';
  }
  return null;
}

/**
 * Your squads, most members first.
 *
 * Alphabetical was the alternative and it is worse here: the list is short, and the squad you
 * actually play with is the one with people in it. `name` breaks ties so the order is stable
 * rather than dependent on however the server happened to return them.
 */
export function orderMySquads(squads: readonly Squad[]): Squad[] {
  return [...squads].sort(
    (a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name),
  );
}
