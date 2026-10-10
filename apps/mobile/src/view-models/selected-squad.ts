import { LEGACY_SQUAD_HANDLE } from '@campus-ball/shared/squad';
import type { Squad } from '@campus-ball/shared/contract';

/**
 * Which squad the Squad tab is showing — CV-79.
 *
 * **Extracted because every constraint on this feature lives in these few lines**, and a decision
 * taken inside a component is one nothing can mutate. That shape has cost this project four
 * defects in two days.
 */

/**
 * **Never derive the default from ordering.** `orderMySquads` sorts by *member count*, so a
 * default of "first in the list" means **your Squad tab silently switches squads when somebody
 * else joins one** — two events nobody would ever connect. That is the trap this function exists
 * to make impossible.
 *
 * The ladder, in order:
 *
 * 1. **A route's requested squad**, if supplied and still joined. A Home card that names one squad
 *    must not open whichever different squad happened to be stored before it.
 * 2. **The stored choice**, if you are still in that squad. Leaving one you had selected must not
 *    strand the tab on a squad you cannot see.
 * 3. **A screen's own local choice**, if it has one and it is still a squad you are in.
 * 4. **The legacy squad**, which CV-67 guarantees you cannot leave — so this is a real floor
 *    rather than a hopeful one.
 * 5. **The lowest id**, and *only* as a last resort. Sorted by id rather than by name or count
 *    because it is the one ordering no other user's action can change.
 *
 * **`local` is a parameter rather than something a caller folds in with `??`** — owner-reported
 * 2026-08-26. The Squad tab used to pass `selectedId ?? stored`, putting its own state first, and
 * because that tab stays mounted while `squad/manage` is pushed over it, a squad switched in
 * Manage wrote the store and came back to a tab that preferred its stale copy. The two surfaces
 * then disagreed for good. That is the *fourth* defect this file's docblock is talking about, and
 * it happened in the one line the extraction did not cover: composing the argument. Taking both
 * values means the precedence is decided here, where it is tested, instead of at each call site.
 *
 * Returns `null` only for zero squads, which **CV-67 makes unreachable** — if it ever happens the
 * guard has broken, and that is a bug to surface rather than a state to design for.
 */
export function resolveSelectedSquad(
  mine: readonly Squad[],
  stored: string | null,
  local: string | null = null,
  requested: string | null = null,
): Squad | null {
  if (mine.length === 0) return null;
  for (const candidate of [requested, stored, local]) {
    if (candidate === null) continue;
    const chosen = mine.find((squad) => squad.id === candidate);
    if (chosen) return chosen;
  }
  const legacy = mine.find((squad) => squad.handle === LEGACY_SQUAD_HANDLE);
  if (legacy) return legacy;
  return [...mine].sort((left, right) => left.id.localeCompare(right.id))[0] ?? null;
}

/**
 * The squad a Call Ball form opens on.
 *
 * A route from the Squad tab is an explicit instruction and therefore outranks both the form's
 * current value and the persisted tab choice. Each lower rung is still validated against current
 * membership, so an old deep link cannot select a squad the viewer has since left.
 */
export function resolveCreateSquad(
  mine: readonly Squad[],
  requested: string | null,
  current: string | null,
  stored: string | null,
): Squad | null {
  for (const candidate of [requested, current, stored]) {
    if (candidate === null) continue;
    const selected = mine.find((squad) => squad.id === candidate);
    if (selected) return selected;
  }
  return resolveSelectedSquad(mine, null);
}

/**
 * **Hidden at one squad**, which is where everybody is for now.
 *
 * A switcher offering a single choice is the stranded-control mistake CV-51's theme toggle
 * already paid for: a control that cannot change anything reads as broken rather than as absent.
 */
export function showsSquadSwitcher(mine: readonly Squad[]): boolean {
  return mine.length > 1;
}
