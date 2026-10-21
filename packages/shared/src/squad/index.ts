import { CREST_COLOUR, CREST_COLOUR_HEX, SQUAD_CREST, type CrestColour } from "../types";
import type { SquadCrestChoice } from "../contract";
export * from "./settings";
export * from "./pitches";
/**
 * The squad handle — the thing people search for and join by.
 *
 * Separate from the display name because `SQUADS_BRIEF.md` allows the name to be changed
 * later while the public join target must stay unambiguous. Uniqueness lives on the handle.
 */

/** The one squad every pre-squads match and player is backfilled onto by migration 0001. */
export const LEGACY_SQUAD_NAME = "Calvin Ballers";

/**
 * The squads the *demo* world shows — CV-147, owner's call 2026-08-28.
 *
 * **The demo used to name its main squad `LEGACY_SQUAD_NAME`, which is the app's own name.** So
 * the first thing anybody opening the demo saw was a squad called Calvin Ballers inside an app
 * called Calvin Ballers, which reads as scaffolding rather than as somebody's actual five-a-side
 * group — and the demo exists to look like a real one. The second squad was `Friday Night FC`.
 *
 * **Names only — the demo's main squad keeps `LEGACY_SQUAD_HANDLE`.** Not because the handle
 * protects anything: I first wrote here that `canLeaveSquad` refuses it and that this is what stops
 * a reviewer leaving their sole squad. **That is false.** `canLeaveSquad` returns `true`
 * unconditionally — its parameter is named `_squad` — and the server's `removeSquadMembershipLocked`
 * selects `normalizedHandle` and never reads it. CV-67's guard was removed deliberately once
 * joining became explicit, and `leave.database.test.ts` pins the current behaviour in a test called
 * *"lets a member leave the original squad now that joining is explicit"*.
 *
 * The handle stays because the fixture squad ref already uses it and churning it buys nothing, and
 * the rename is a display-name change either way — which is a supported state, since the product
 * separates the two ("renaming changes the display name; the searchable handle stays the same").
 *
 * **`LEGACY_SQUAD_NAME` itself must not move.** It is the real production squad, and
 * `legacy-squad.test.ts` pins the constant against migration 0001's SQL literal.
 */
export const DEMO_SQUAD_NAME = "Riverside FC";
export const DEMO_SECOND_SQUAD_NAME = "Eastside United";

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

/* ------------------------------------------------------------------ *
 * The squad surface's rules — CV-68
 *
 * **Moved here from `apps/mobile/src/view-models/squads.ts` rather than copied**, on the day
 * CV-64 consolidated `isFinished` for having been copied. These are pure functions over contract
 * types with no platform in them, and the web surface needs the same three answers the phone
 * does. A second copy is how CV-49 happened, and it would have been written by me, today, hours
 * after filing the row about it.
 * ------------------------------------------------------------------ */

import type { OffAppOpponentMatch, Squad, SquadOpponentSuggestion, SquadSearchResult } from "../contract";

export type SquadOpponentHistory = {
  opponentId: string;
  latestEndedAt: string;
  matchupCount: number;
};

/**
 * Deterministic two-phase opponent ranking shared by the real and mock APIs.
 * Eligibility is supplied separately so historical private or unavailable squads cannot leak.
 */
export function rankSquadOpponentSuggestions(
  eligible: readonly SquadSearchResult[],
  history: readonly SquadOpponentHistory[],
): SquadOpponentSuggestion[] {
  const eligibleById = new Map(eligible.map((squad) => [squad.id, squad]));
  const historyById = new Map<string, SquadOpponentHistory>();
  for (const row of history) {
    if (!eligibleById.has(row.opponentId)) continue;
    const previous = historyById.get(row.opponentId);
    if (!previous) {
      historyById.set(row.opponentId, row);
      continue;
    }
    historyById.set(row.opponentId, {
      opponentId: row.opponentId,
      latestEndedAt: previous.latestEndedAt > row.latestEndedAt
        ? previous.latestEndedAt
        : row.latestEndedAt,
      matchupCount: previous.matchupCount + row.matchupCount,
    });
  }

  const rows = [...historyById.values()];
  const recent = [...rows]
    .sort((left, right) =>
      right.latestEndedAt.localeCompare(left.latestEndedAt) ||
      left.opponentId.localeCompare(right.opponentId))
    .slice(0, 3);
  const selected = new Set(recent.map((row) => row.opponentId));
  const frequent = [...rows]
    .filter((row) => !selected.has(row.opponentId))
    .sort((left, right) =>
      right.matchupCount - left.matchupCount ||
      right.latestEndedAt.localeCompare(left.latestEndedAt) ||
      left.opponentId.localeCompare(right.opponentId))
    .slice(0, 3);
  for (const row of frequent) selected.add(row.opponentId);

  const ranked: SquadOpponentSuggestion[] = [
    ...recent.map((row) => ({ ...eligibleById.get(row.opponentId)!, reason: "recent" as const })),
    ...frequent.map((row) => ({ ...eligibleById.get(row.opponentId)!, reason: "frequent" as const })),
  ];
  const discovery = eligible
    .filter((squad) => !selected.has(squad.id))
    .sort((left, right) =>
      normalizeSquadHandle(left.name).localeCompare(normalizeSquadHandle(right.name)) ||
      left.id.localeCompare(right.id));
  for (const squad of discovery) {
    if (ranked.length === 6) break;
    ranked.push({ ...squad, reason: "discover" });
  }
  return ranked;
}

function comparableSquadName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/\bf\.?\s*c\.?\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function editDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1]! + 1,
        previous[rightIndex]! + 1,
        previous[rightIndex - 1]! + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length]!;
}

function trigrams(value: string): Set<string> {
  const compact = value.replace(/\s/g, "");
  const result = new Set<string>();
  for (let index = 0; index <= compact.length - 3; index += 1) {
    result.add(compact.slice(index, index + 3));
  }
  return result;
}

function trigramSimilarity(left: string, right: string): number {
  const leftSet = trigrams(left);
  const rightSet = trigrams(right);
  if (leftSet.size === 0 || rightSet.size === 0) return 0;
  let shared = 0;
  for (const value of leftSet) if (rightSet.has(value)) shared += 1;
  return (2 * shared) / (leftSet.size + rightSet.size);
}

/**
 * Finds likely public-squad equivalents for a name entered through the off-app path.
 * Short or generic input never receives fuzzy treatment; the off-app path is never blocked.
 */
export function matchOffAppOpponentName(
  eligible: readonly SquadSearchResult[],
  input: string,
): OffAppOpponentMatch[] {
  const query = comparableSquadName(input);
  if (query.length < 3) return [];
  const queryCompact = query.replace(/\s/g, "");

  return eligible.flatMap((squad) => {
    const name = comparableSquadName(squad.name);
    const handle = comparableSquadName(squad.handle);
    let reason: OffAppOpponentMatch["reason"] | null = null;
    let score = Number.POSITIVE_INFINITY;
    if (name === query) {
      reason = "name";
      score = 0;
    } else if (handle === query) {
      reason = "handle";
      score = 1;
    } else if (queryCompact.length >= 6) {
      const distance = editDistance(queryCompact, name.replace(/\s/g, ""));
      const threshold = queryCompact.length >= 10 ? 2 : 1;
      const similarity = trigramSimilarity(query, name);
      if (distance <= threshold || similarity >= 0.72) {
        reason = "close";
        score = 10 + distance - similarity;
      }
    }
    return reason === null ? [] : [{ squad, reason, score }];
  })
    .sort((left, right) => left.score - right.score || left.squad.name.localeCompare(right.squad.name))
    .slice(0, 3)
    .map(({ squad, reason }) => ({ ...squad, reason }));
}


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

/** Every explicitly joined squad can be left; confirmation belongs to the calling surface. */
export function canLeaveSquad(_squad: { handle: string }): boolean {
  return true;
}

/**
 * **Assembles a crest from three nullable database columns, or refuses to.**
 *
 * The columns are plain text and the contract owns both sets, so a row can name a shape or a colour
 * this build has never heard of — the likelier direction than the reverse, since the server and the
 * app stores update on different days. Anything unrecognised, or any partial row, resolves to
 * `null`, which every crest surface already renders as initials.
 *
 * **Partial is treated as absent rather than patched with a default.** A shape with one missing
 * colour is a row that should not exist; inventing the other half would paint a squad a colour
 * nobody chose and hide the fact that something went wrong writing it.
 */
export function squadCrest(
  id: string | null | undefined,
  primary: string | null | undefined,
  secondary: string | null | undefined,
): SquadCrestChoice | null {
  const known = <T extends string>(set: readonly T[], value: string | null | undefined): T | null =>
    value !== null && value !== undefined && (set as readonly string[]).includes(value) ? (value as T) : null;
  const shape = known(SQUAD_CREST, id);
  const one = known(CREST_COLOUR, primary);
  const two = known(CREST_COLOUR, secondary);
  return shape !== null && one !== null && two !== null
    ? { id: shape, primary: one, secondary: two }
    : null;
}

/**
 * The neutral a crest is drawn on, chosen from the crest's own primary colour.
 *
 * **The palette gets to be saturated because this exists.** Legibility has to be solved somewhere:
 * solving it in the paint is what produced thirteen muted mid-tones and made pure white and pure
 * black impossible, because a colour that must clear a threshold on both a near-black and a
 * near-white background can only ever be mid-grey-ish. Solving it here costs nothing — the plate
 * is picked *per crest*, so white gets a dark backing and black gets a light one and neither has
 * to compromise.
 *
 * Keyed to the primary rather than to the theme on purpose: a theme-dependent plate would flip
 * under somebody's phone setting and a crest that reads as dark-on-light for one member would read
 * as light-on-dark for another. **A crest is an identity and should look the same to everybody.**
 *
 * The two neutrals are near-black and near-white rather than pure, so that a pure white or pure
 * black *emblem* still has an edge against its own plate.
 */
export function crestPlate(primary: CrestColour): string {
  const hex = CREST_COLOUR_HEX[primary];
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.4 ? "#171d1a" : "#eef2f0";
}

/**
 * The colour pairs the shape strip shows itself off in.
 *
 * **The picker used to draw all twelve shapes in the same pair** — whatever the current crest
 * used, or the default crimson-on-white before anything was picked. So the first thing anybody
 * choosing a crest saw was twelve red badges, which answers "what shapes are there" and hides the
 * larger half of the question: thirteen colours in either slot is 156 combinations, and none of
 * them were visible until you had already committed to a shape and gone looking for the colour
 * rows. Owner-reported 2026-08-26.
 *
 * One pair per shape, spread across the palette so the strip doubles as the colour sampler. The
 * order is deliberate rather than generated — adjacent cells are kept far apart in hue and in
 * lightness, because a strip that fades gradually from one colour to the next reads as a gradient
 * rather than as a set of choices.
 *
 * **Indexed by position, not by shape id**, so adding a crest to `SQUAD_CREST` cannot silently
 * leave it without a pair; it wraps.
 */
export const CREST_SHOWCASE: readonly { primary: CrestColour; secondary: CrestColour }[] = [
  { primary: "white", secondary: "black" },
  { primary: "crimson", secondary: "white" },
  { primary: "royal", secondary: "gold" },
  { primary: "gold", secondary: "black" },
  { primary: "forest", secondary: "white" },
  { primary: "black", secondary: "gold" },
  { primary: "sky", secondary: "navy" },
  { primary: "orange", secondary: "black" },
  { primary: "violet", secondary: "gold" },
  { primary: "teal", secondary: "white" },
  { primary: "rose", secondary: "black" },
  { primary: "navy", secondary: "gold" },
];

/** The showcase pair for the shape at `index`, wrapping so the list can never run short. */
export function crestShowcase(index: number): { primary: CrestColour; secondary: CrestColour } {
  return CREST_SHOWCASE[index % CREST_SHOWCASE.length] ?? CREST_SHOWCASE[0]!;
}
