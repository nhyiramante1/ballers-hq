/**
 * The squad handle — the thing people search for and join by.
 *
 * Separate from the display name because `SQUADS_BRIEF.md` allows the name to be changed
 * later while the public join target must stay unambiguous. Uniqueness lives on the handle.
 */

/** The one squad every pre-squads match and player is backfilled onto by migration 0001. */
export const LEGACY_SQUAD_NAME = "Calvin Ballers";

/**
 * Turns a requested name into a normalised, case-insensitive handle.
 *
 * **Deliberately lossy and deliberately not reversible.** Two names that differ only by
 * case, punctuation or spacing must collide, because the point is that a person typing a
 * squad's name into search reaches one squad rather than choosing between three that look
 * identical. The uniqueness constraint in `schema.ts` is on this output, so the collision is
 * enforced by the database rather than by whoever remembers to check.
 *
 * ASCII-only by consequence rather than by intent: characters outside `a-z0-9` collapse to
 * separators. That is a real limitation for a name in another script — it would normalise to
 * an empty handle — and the caller has to reject that rather than store it. Recorded here
 * rather than discovered by whoever first types one.
 */
export function normalizeSquadHandle(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * The legacy squad's handle, derived rather than written out.
 *
 * Migration `0001` contains this string as a SQL literal — it has to, since SQL cannot call
 * TypeScript. `packages/db/src/legacy-squad.test.ts` asserts the two agree, so the literal
 * cannot drift from the rule. Five separate defects in this repo have come from one value
 * living in two places; this is the cheapest available guard against a sixth.
 */
export const LEGACY_SQUAD_HANDLE = normalizeSquadHandle(LEGACY_SQUAD_NAME);
