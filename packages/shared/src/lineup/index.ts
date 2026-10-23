import type { LineupAssignment, LineupSlot } from "../contract";
import { POSITION, START_RATING, type Position, type Team } from "../types";

export type LineupCandidate = {
  playerId: string;
  rating: number | null;
  /** Primary first, secondary second. Empty means neutral, not bad at every position. */
  positions: readonly Position[];
};

export type LineupNotificationRosterEntry = {
  playerId: string;
  userId: string | null;
  team: Team | null;
  slot: LineupSlot | null;
};

/**
 * Resolve one lineup write to notification recipients from the pre-write roster snapshot.
 *
 * Returning an empty list for an unchanged assignment set is the important contract: callers
 * may still accept an idempotent save, but it is not news. When `wholeSide` is true, one changed
 * assignment notifies every registered player in the supplied side snapshot (including an
 * unassigned bench player); otherwise only a player whose own slot changed is included.
 */
export function lineupChangeNotificationUserIds(
  roster: readonly LineupNotificationRosterEntry[],
  assignments: readonly LineupAssignment[],
  actorId: string,
  wholeSide: boolean,
): string[] {
  const next = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
  const changed = roster.filter((player) => {
    const assignment = next.get(player.playerId);
    return player.team !== (assignment?.team ?? null) ||
      player.slot?.position !== assignment?.slot.position ||
      player.slot?.ordinal !== assignment?.slot.ordinal;
  });
  if (changed.length === 0) return [];

  const recipients = wholeSide ? roster : changed;
  return [...new Set(recipients.flatMap((player) =>
    player.userId && player.userId !== actorId ? [player.userId] : []))];
}

type SlottedTeam = {
  assignments: LineupAssignment[];
  preferenceCost: number;
};

const POSITION_COST_WEIGHT = 2;
const OUTFIELD_ORDER: readonly Position[] = ["mid", "def", "fwd"];

/** The canonical comparison between the confirmed roster and saved lineup assignments. */
export function lineupRosterIsStale(
  eligiblePlayerIds: Iterable<string>,
  assignedPlayerIds: Iterable<string>,
  benchPlayerIds?: Iterable<string>,
): boolean {
  const eligible = new Set(eligiblePlayerIds);
  const assigned = new Set(assignedPlayerIds);
  if (benchPlayerIds !== undefined) {
    const represented = new Set([...assigned, ...benchPlayerIds]);
    return eligible.size !== represented.size || [...eligible].some((id) => !represented.has(id));
  }
  // A confirmed player may deliberately be unassigned: that is the bench. The lineup is stale
  // only when somebody currently on the pitch is no longer eligible. A new confirmation can sit
  // on the bench without invalidating the formation already on the grass.
  return [...assigned].some((id) => !eligible.has(id));
}

function playerRating(player: LineupCandidate): number {
  return player.rating ?? START_RATING;
}

/**
 * **Positions sit on a line, and the old cost did not know it — CV-167.**
 *
 * **Owner, device pass:** *"generate balanced lineup always puts the fwd in goal, even when I move
 * the fwd to the fwd position it would always move him to goal."*
 *
 * The balancer was never wrong; **this function was.** It returned a flat `3` for every position a
 * player had not listed, so *striker in goal* and *defender in goal* were priced identically. Once
 * they tie, putting the defender in goal is strictly worse arithmetic — it displaces two other
 * players for no gain — so the greedy pass and the swap pass both correctly refused it, and the
 * striker stayed in goal. **An optimal solver for the wrong cost function.**
 *
 * `POSITION` is already declared in football order — `gk · def · mid · fwd` — so the distance
 * between two positions along it is a real measure of how far somebody has been moved. A defender
 * in goal has moved one step; a striker in goal has moved three, which is the largest displacement
 * the game has.
 *
 * **Squared, because linear is not enough, and that is arithmetic rather than taste.** The
 * alternative to one player moving three steps is three players each moving one. Linear distance
 * prices those the same (`3 = 1+1+1`), so the tie the owner reported would survive in a new form.
 * Squaring makes the far move dearer than any number of near ones — `9 > 3` — which is what makes
 * the rotation win.
 *
 * **`2 +` so an undeclared neighbour cannot tie the owner-reported all-listed arrangement.** A
 * player listing `[fwd, mid]` still pays `1` for the declared secondary, while the closest
 * undeclared position costs `3`. Declaring a position has to be worth something:
 *
 * ```
 * 0  primary        1  secondary        3  one step off        6  two steps        11  three steps
 * ```
 *
 * This deliberately adds one point to every undeclared placement while leaving primary,
 * secondary and neutral-player costs unchanged. `POSITION_COST_WEIGHT` stays at 2, so the change
 * is confined to the owner-requested listed-versus-unlisted preference boundary.
 */
function preferenceCost(player: LineupCandidate, position: Position): number {
  // Neutral, not bad everywhere: someone who has stated nothing is not being displaced by anything.
  if (player.positions.length === 0) return 1;
  if (player.positions[0] === position) return 0;
  if (player.positions[1] === position) return 1;
  const target = POSITION.indexOf(position);
  const nearest = Math.min(
    ...player.positions.map((listed) => Math.abs(POSITION.indexOf(listed) - target)),
  );
  /**
   * **Unlisted costs more than a listed second choice plus a first choice — owner, 2026-09-15.** At
   * `1 + distance²` a defender moved one line up (2) tied with moving a mid/fwd player to his second
   * choice (1) while the defender took his (1), and the tie-break put the defender in attack on the
   * demo hero. Two points of floor make that unlisted alternative lose to the all-listed arrangement.
   */
  return 2 + nearest * nearest;
}

/**
 * **Where one assigned player is drawn on the pitch, as percentages of it.**
 *
 * Extracted from `formation-pitch.tsx` on 2026-08-26 so the web formation view computes the
 * *identical* layout rather than growing a second implementation. Two renderers each doing their
 * own trigonometry is how the same lineup ends up looking like two different formations, and the
 * numbers below carry measured reasoning that would not survive being retyped.
 *
 * **Percentages, not units.** React Native wants a `DimensionValue` string and the DOM wants a CSS
 * length; neither belongs in shared code. The renderer formats — this only decides where.
 *
 * **A structural shape, not `MatchPlayer`.** The math needs an identity, a side, a line and an
 * ordinal, and nothing else. Taking the contract type instead would drag the whole player record
 * into a pure geometry function and make it untestable without building a full roster.
 */
export type LineupMarker = {
  id: string;
  team: Team;
  position: Position;
  ordinal: number;
};

/**
 * How far across its line a marker sits, 0–100.
 *
 * A lone player owns the centre of their positional line. Width only communicates a partnership
 * (or larger line), so applying it to one player made a false formation.
 *
 * Each line owns a different natural width: midfield is narrowest, forwards sit farther out, and
 * defenders form the widest base. Larger rows expand in measured steps while the fixed marker box
 * remains the collision unit.
 */
export function lineupMarkerX(index: number, rowSize: number, position: Position): number {
  if (rowSize === 1) return 50;
  const pairHalfWidth: Record<Position, number> = { gk: 14, def: 24, mid: 12, fwd: 19 };
  const expansion: Record<Position, number> = { gk: 8, def: 6, mid: 12, fwd: 8 };
  const halfWidth = Math.min(36, pairHalfWidth[position] + Math.max(0, rowSize - 2) * expansion[position]);
  return 50 - halfWidth + (index / (rowSize - 1)) * halfWidth * 2;
}

/**
 * How far down the pitch a line sits, 0–100. Team `b` occupies the upper half; `a` mirrors it.
 *
 * These compact bands make each side read as a unit while retaining a full marker box between
 * neighbouring positional lines at the 390px review width.
 *
 * **Re-centred 2026-08-24 to follow the rebalanced drop bands in `lineup/[id].tsx`.** Those bands
 * moved (gk 11%→7%, the space going to mid and fwd), and `def` at 23.5 was left half a point from
 * the bottom edge of a band ending at 24 — drawn as if it were spilling into midfield. Every marker
 * now sits at least 2 points inside its own band.
 *
 * `gk` is the one that is *not* its band's centre. Centring it would put it at 5.5, and since the
 * vertical value is the marker's *middle* (the renderer offsets by half the marker height), a roomy
 * 58px box would then start 1.4px from the top of the pitch and clip. 7 keeps ~10px of clearance.
 * The minimum gap between neighbouring lines rises to 61px, so the promise the first sentence makes
 * still holds — by more than it did before.
 */
export function lineupMarkerY(team: Team, position: Position): number {
  const upper: Record<Position, number> = { gk: 7, def: 18, mid: 31, fwd: 43.5 };
  return team === "b" ? upper[position] : 100 - upper[position];
}

/**
 * The full placement for one marker among its peers.
 *
 * Position within the line comes from `ordinal` order, so two renderers given the same roster
 * always agree on who stands where — the ordering is the lineup's, not the array's.
 */
export function lineupMarkerCoordinates(
  marker: LineupMarker,
  peers: readonly LineupMarker[],
): { xPercent: number; yPercent: number } {
  const row = peers
    .filter((candidate) => candidate.team === marker.team && candidate.position === marker.position)
    .sort((left, right) => left.ordinal - right.ordinal);
  const index = Math.max(0, row.findIndex((candidate) => candidate.id === marker.id));
  return {
    xPercent: lineupMarkerX(index, row.length, marker.position),
    yPercent: lineupMarkerY(marker.team, marker.position),
  };
}

/**
 * A formation that scales from tiny-sided games without fixing the product to 4-3-3.
 * Goal exists only when this side has a listed keeper; otherwise every player is placed on an
 * outfield line, starting `mid`, then `def + fwd`, then `def + mid + fwd`.
 */
export function lineupSlots(teamSize: number, hasGoalkeeper = true): LineupSlot[] {
  if (teamSize <= 0) return [];
  const counts: Record<Position, number> = { gk: hasGoalkeeper ? 1 : 0, def: 0, mid: 0, fwd: 0 };
  const outfieldCount = teamSize - counts.gk;
  if (hasGoalkeeper) {
    for (let index = 0; index < outfieldCount; index += 1) {
      const position = OUTFIELD_ORDER[index % OUTFIELD_ORDER.length];
      if (position) counts[position] += 1;
    }
  } else if (outfieldCount === 1) counts.mid = 1;
  else if (outfieldCount === 2) {
    counts.def = 1;
    counts.fwd = 1;
  } else {
    const base = Math.min(outfieldCount, 3);
    if (base >= 1) counts.def = 1;
    if (base >= 2) counts.mid = 1;
    if (base >= 3) counts.fwd = 1;
  }
  if (!hasGoalkeeper) {
    const establishedOutfield = Math.min(outfieldCount, 3);
    for (let index = establishedOutfield; index < outfieldCount; index += 1) {
      const position = OUTFIELD_ORDER[(index - establishedOutfield) % OUTFIELD_ORDER.length];
      if (position) counts[position] += 1;
    }
  }
  return (["gk", "def", "mid", "fwd"] as const).flatMap((position) =>
    Array.from({ length: counts[position] }, (_, index) => ({
      position,
      ordinal: index + 1,
    })),
  );
}

/** Bounded small-sided alternatives; the current shape is first and wins exact ties. */
function preferredShapes(players: readonly LineupCandidate[]): LineupSlot[][] {
  const hasKeeper = players.some(player => player.positions.includes('gk'));
  const fallback = lineupSlots(players.length, hasKeeper);
  // Preserve large-match reachability/performance and the neutral-roster default.
  if (players.length > 11 || players.every(player => player.positions.length === 0)) return [fallback];
  const outfield = players.length - Number(hasKeeper);
  const shapes = [fallback];
  const key = (slots: readonly LineupSlot[]) => ['def', 'mid', 'fwd'].map(position =>
    slots.filter(slot => slot.position === position).length).join(':');
  const fallbackKey = key(fallback);
  // Tiny games may omit a line. Five or more outfielders retain all three lines;
  // no alternative crowds more than five players (or a small side's majority + one) onto a row.
  const minimum = outfield >= 5 ? 1 : 0;
  const maximum = Math.min(5, Math.ceil(outfield / 2) + 1);
  for (let def = minimum; def <= maximum; def++) {
    for (let mid = minimum; mid <= maximum; mid++) {
      const fwd = outfield - def - mid;
      if (fwd < minimum || fwd > maximum || `${def}:${mid}:${fwd}` === fallbackKey) continue;
      const counts = { gk: Number(hasKeeper), def, mid, fwd };
      shapes.push(POSITION.flatMap(position => Array.from({ length: counts[position] }, (_, i) =>
        ({ position, ordinal: i + 1 }))));
    }
  }
  return shapes;
}

function slotTeam(
  players: readonly LineupCandidate[],
  team: Team,
  formationSlots?: readonly LineupSlot[],
): SlottedTeam {
  const ordered = [...players].sort((left, right) => left.playerId.localeCompare(right.playerId));
  const shapes = formationSlots ? [formationSlots] : preferredShapes(ordered);
  let slots = [...shapes[0] ?? []];
  if (slots.length !== ordered.length) {
    throw new Error("A formation needs exactly one slot per selected player");
  }
  if (ordered.length === 0) return { assignments: [], preferenceCost: 0 };

  /**
   * **Exact assignment over how many of each position remain** — Codex New's P1 on the bitmask
   * version, 2026-09-15. Slots differ only by position (their ordinals are just order within a
   * line), so the state is the player index plus the remaining count for each of the four positions.
   * A 20-player side has at most 784 remaining-count vectors and no size limit applies, so a 40-player ordinary
   * roster or a 17-player squad side is served rather than refused, and swaps in `balanceLineup`
   * stay cheap.
   *
   * The tie-break is structural: players are ordered by id, positions in canonical order, and an
   * equal-cost choice keeps the earlier position. Ordinals are then handed out within each position
   * in player order, which is the lowest-slot-index sequence the bitmask version produced.
   */
  const positions = ["gk", "def", "mid", "fwd"] as const;
  const countsFor = (shape: readonly LineupSlot[]) => positions.map(position =>
    shape.filter(slot => slot.position === position).length);
  const hasListedGoalkeeper = ordered.some((player) => player.positions.includes("gk"));
  const primaryWeight = ordered.length * 11 + 1; // Larger than every possible legacy displacement cost combined.
  const costs = ordered.map((player) => positions.map((position) =>
    position === "gk" && hasListedGoalkeeper && !player.positions.includes("gk")
      ? Number.POSITIVE_INFINITY
      : preferenceCost(player, position) + (formationSlots || player.positions.length === 0 ? 0
        : !player.positions.includes(position) ? primaryWeight * (ordered.length + 1)
          : player.positions[0] !== position ? primaryWeight : 0)));
  const memo = new Map<string, { cost: number; choice: number }>();

  function solve(playerIndex: number, counts: readonly number[]): number {
    if (playerIndex === ordered.length) return 0;
    const key = `${playerIndex}|${counts.join(",")}`;
    const known = memo.get(key);
    if (known) return known.cost;
    let best = { cost: Number.POSITIVE_INFINITY, choice: -1 };
    for (let positionIndex = 0; positionIndex < positions.length; positionIndex += 1) {
      if ((counts[positionIndex] ?? 0) === 0) continue;
      const next = counts.map((count, index) => index === positionIndex ? count - 1 : count);
      const cost = (costs[playerIndex]?.[positionIndex] ?? 0) + solve(playerIndex + 1, next);
      if (cost < best.cost) best = { cost, choice: positionIndex };
    }
    memo.set(key, best);
    return best.cost;
  }

  // All shapes share this memo: an assignment suffix depends only on remaining line counts,
  // not on which shape reached it. Avoid a separate solver pass per shape in every balance swap.
  let best = Number.POSITIVE_INFINITY;
  for (const shape of shapes) {
    const score = solve(0, countsFor(shape));
    if (score < best) { best = score; slots = [...shape]; }
  }
  const counts = countsFor(slots);
  const ordinals = positions.map((position) => slots
    .filter((slot) => slot.position === position)
    .map((slot) => slot.ordinal)
    .sort((left, right) => left - right));
  const assignments: LineupAssignment[] = [];
  for (const [playerIndex, player] of ordered.entries()) {
    const choice = memo.get(`${playerIndex}|${counts.join(",")}`)?.choice ?? -1;
    const position = positions[choice];
    if (position === undefined) throw new Error("Optimal lineup slotting failed to choose a complete assignment");
    counts[choice] = (counts[choice] ?? 0) - 1;
    const ordinal = ordinals[choice]?.shift();
    if (ordinal === undefined) throw new Error("Formation slotting exhausted a positional line");
    assignments.push({ playerId: player.playerId, team, slot: { position, ordinal } });
  }
  // Preserve the existing rating-versus-position weighting of the cross-side balancer.
  const legacyCost = assignments.reduce((sum, row, i) => sum + preferenceCost(ordered[i]!, row.slot.position), 0);
  return { assignments, preferenceCost: legacyCost };
}

/** Assigns positions within one persisted squad side without redistributing its players. */
export function assignLineupSide(
  candidates: readonly LineupCandidate[],
  team: Team,
): LineupAssignment[] {
  return slotTeam(candidates, team).assignments
    .sort((left, right) => left.playerId.localeCompare(right.playerId));
}

function proposal(teamA: readonly LineupCandidate[], teamB: readonly LineupCandidate[]) {
  const a = slotTeam(teamA, "a");
  const b = slotTeam(teamB, "b");
  const ratingA = teamA.reduce((total, player) => total + playerRating(player), 0);
  const ratingB = teamB.reduce((total, player) => total + playerRating(player), 0);
  return {
    assignments: [...a.assignments, ...b.assignments],
    cost: Math.abs(ratingA - ratingB) + (a.preferenceCost + b.preferenceCost) * POSITION_COST_WEIGHT,
  };
}

/** Deterministic two-side proposal using ratings first and soft position preferences too. */
export function balanceLineup(candidates: readonly LineupCandidate[]): LineupAssignment[] {
  const ordered = [...candidates].sort((left, right) =>
    playerRating(right) - playerRating(left) || left.playerId.localeCompare(right.playerId));
  let teamA = ordered.filter((_, index) => index % 4 === 0 || index % 4 === 3);
  let teamB = ordered.filter((_, index) => index % 4 === 1 || index % 4 === 2);
  let current = proposal(teamA, teamB);

  // Equal-count swaps preserve the one-player maximum size difference from the snake draft.
  for (let pass = 0; pass < ordered.length; pass += 1) {
    let best = current;
    let bestTeams: { a: LineupCandidate[]; b: LineupCandidate[] } | null = null;
    for (let aIndex = 0; aIndex < teamA.length; aIndex += 1) {
      for (let bIndex = 0; bIndex < teamB.length; bIndex += 1) {
        const nextA = [...teamA];
        const nextB = [...teamB];
        const aPlayer = nextA[aIndex];
        const bPlayer = nextB[bIndex];
        if (!aPlayer || !bPlayer) continue;
        nextA[aIndex] = bPlayer;
        nextB[bIndex] = aPlayer;
        const next = proposal(nextA, nextB);
        if (next.cost < best.cost) {
          best = next;
          bestTeams = { a: nextA, b: nextB };
        }
      }
    }
    if (!bestTeams) break;
    teamA = bestTeams.a;
    teamB = bestTeams.b;
    current = best;
  }

  return current.assignments.sort((left, right) => left.playerId.localeCompare(right.playerId));
}

export type ConfirmedLineupCandidate = LineupCandidate & {
  /** ISO instant of the answer that made this player eligible. Earlier answers start first. */
  confirmedAt: string;
};

function earliestConfirmations(
  candidates: readonly ConfirmedLineupCandidate[],
  count: number,
): ConfirmedLineupCandidate[] {
  return [...candidates]
    .sort((left, right) => Date.parse(left.confirmedAt) - Date.parse(right.confirmedAt) ||
      left.playerId.localeCompare(right.playerId))
    .slice(0, count);
}

function refillOrdinaryFormation(
  selected: readonly ConfirmedLineupCandidate[],
  formation: readonly LineupAssignment[],
): LineupAssignment[] {
  const previous = new Map(formation.map((assignment) => [assignment.playerId, assignment]));
  const oddSizes = selected.length % 2 === 0
    ? [selected.length / 2]
    : [Math.floor(selected.length / 2), Math.ceil(selected.length / 2)];
  const previousA = selected.filter((candidate) => previous.get(candidate.playerId)?.team === "a").length;
  const targetA = oddSizes.reduce((best, candidate) =>
    Math.abs(candidate - previousA) < Math.abs(best - previousA) ? candidate : best, oddSizes[0] ?? 0);
  const capacities = { a: targetA, b: selected.length - targetA };
  const teams = new Map<string, Team>();
  const counts = { a: 0, b: 0 };
  const totals = { a: 0, b: 0 };

  // Existing starters keep their side while that side still has room. When a side must shrink,
  // the earliest confirmations retain it and the latest overflow is the only group rebalanced.
  for (const candidate of selected) {
    const team = previous.get(candidate.playerId)?.team;
    if (team && counts[team] < capacities[team]) {
      teams.set(candidate.playerId, team);
      counts[team] += 1;
      totals[team] += playerRating(candidate);
    }
  }
  for (const candidate of selected) {
    if (teams.has(candidate.playerId)) continue;
    const available = (["a", "b"] as const).filter((team) => counts[team] < capacities[team]);
    const team = available.length === 1
      ? available[0]!
      : (totals.a <= totals.b ? "a" : "b");
    teams.set(candidate.playerId, team);
    counts[team] += 1;
    totals[team] += playerRating(candidate);
  }

  return (["a", "b"] as const).flatMap((team) => {
    const teamPlayers = selected.filter((candidate) => teams.get(candidate.playerId) === team);
    const targetSlots = assignLineupSide(teamPlayers, team).map(row => row.slot);
    const availableSlots = new Map(targetSlots.map((slot) => [`${slot.position}:${slot.ordinal}`, slot]));
    const listedKeepers = teamPlayers.filter((candidate) => candidate.positions.includes("gk"));
    const validPriorKeeper = listedKeepers.find((candidate) =>
      previous.get(candidate.playerId)?.team === team &&
      previous.get(candidate.playerId)?.slot.position === "gk");
    const keeperToMove = validPriorKeeper ? null : listedKeepers[0]?.playerId ?? null;
    const kept: LineupAssignment[] = [];
    const remaining: ConfirmedLineupCandidate[] = [];
    for (const candidate of teamPlayers) {
      const prior = previous.get(candidate.playerId);
      const key = prior ? `${prior.slot.position}:${prior.slot.ordinal}` : "";
      const slot = availableSlots.get(key);
      const validGoalkeeper = prior?.slot.position !== "gk" || candidate.positions.includes("gk");
      const reservedForGoal = candidate.playerId === keeperToMove && prior?.slot.position !== "gk";
      if (prior?.team === team && slot && validGoalkeeper && !reservedForGoal) {
        kept.push({ playerId: candidate.playerId, team, slot });
        availableSlots.delete(key);
      } else {
        remaining.push(candidate);
      }
    }
    return [...kept, ...slotTeam(remaining, team, [...availableSlots.values()]).assignments];
  }).sort((left, right) => left.playerId.localeCompare(right.playerId));
}

/** Add newly confirmed players without changing any surviving placement or deliberate bench. */
export function extendManualLineup(
  candidates: readonly ConfirmedLineupCandidate[],
  formation: readonly LineupAssignment[],
  fixedTeams: ReadonlyMap<string, Team> | null,
  maxPlayers: number | null,
  squadSides: boolean,
  knownBenchIds: readonly string[] = [],
): LineupAssignment[] {
  const eligible = new Map(candidates.map(player => [player.playerId, player]));
  const result = formation.filter(row => eligible.has(row.playerId)).map(row => ({ ...row, slot: { ...row.slot } }));
  const represented = new Set([...result.map(row => row.playerId), ...knownBenchIds]);
  const side = (team: Team) => result.filter(row => row.team === team);
  const average = (team: Team) => {
    const rows = side(team);
    return rows.length ? rows.reduce((sum,row) => sum + playerRating(eligible.get(row.playerId)!),0) / rows.length : 0;
  };
  for (const player of earliestConfirmations(candidates, candidates.length)) {
    if (represented.has(player.playerId)) continue;
    const team = fixedTeams?.get(player.playerId) ?? (side('a').length !== side('b').length
      ? side('a').length < side('b').length ? 'a' : 'b'
      : average('a') <= average('b') ? 'a' : 'b');
    const rows = side(team);
    if (maxPlayers !== null && (squadSides ? rows.length >= Math.floor(maxPlayers / 2) : result.length >= maxPlayers)) continue;
    // Outfield rows scale just as they do in the editor. Goal has a single slot.
    const position = [...player.positions, ...OUTFIELD_ORDER].find(position =>
      position !== 'gk' || !rows.some(row => row.slot.position === 'gk')) ?? 'mid';
    const used = new Set(rows.filter(row => row.slot.position === position).map(row => row.slot.ordinal));
    let ordinal = 1;
    while (used.has(ordinal)) ordinal++;
    result.push({ playerId: player.playerId, team, slot: { position, ordinal } });
  }
  return result.sort((a,b) => a.playerId.localeCompare(b.playerId));
}

/**
 * Generate into the formation already on the grass.
 *
 * The first generation and every refill put the earliest confirmations on the pitch, up to the
 * match maximum. An existing formation supplies placements to preserve where the resized shape
 * still has the same slot; it no longer freezes pitch capacity.
 */
export function fillLineupFormation(
  candidates: readonly ConfirmedLineupCandidate[],
  formation: readonly LineupAssignment[] | null,
  fixedTeams: ReadonlyMap<string, Team> | null,
  maxPlayers: number | null = null,
  /**
   * **One side, no opponent roster — a typed off-app opponent (owner, 2026-09-30).** Its lineup is
   * fixed to side `a`, but there is no other side whose shape must be kept, so like an ordinary match
   * the pitch grows with the earliest confirmations up to the maximum instead of freezing at the size
   * of the first generation. Squad-v-squad sides keep their existing per-side capacity.
   */
  oneSideGrows = false,
  /**
   * A real squad opponent owns the other side. Each generated side follows its own confirmations
   * up to half the match maximum; overflow stays confirmed and therefore remains on that squad's
   * bench. Manual sides are merged by the caller and never pass through this generator.
   */
  squadSidesGrow = false,
): LineupAssignment[] {
  const sideLimit = (side: readonly ConfirmedLineupCandidate[]): number =>
    squadSidesGrow && maxPlayers !== null ? Math.floor(maxPlayers / 2)
      : oneSideGrows ? maxPlayers ?? side.length
        : side.length;
  if (formation === null) {
    if (fixedTeams === null) {
      return balanceLineup(earliestConfirmations(candidates, maxPlayers ?? candidates.length));
    }
    return (["a", "b"] as const).flatMap((team) => {
      const side = candidates.filter((candidate) => fixedTeams.get(candidate.playerId) === team);
      return assignLineupSide(
        earliestConfirmations(side, sideLimit(side)),
        team,
      );
    });
  }

  if (fixedTeams === null) {
    const selected = earliestConfirmations(candidates, maxPlayers ?? candidates.length);
    return refillOrdinaryFormation(selected, formation);
  }

  const positions = ["gk", "def", "mid", "fwd"] as const;
  const slots = (team: Team) => positions.flatMap((position) => {
    const count = formation.filter((assignment) =>
      assignment.team === team && assignment.slot.position === position).length;
    return Array.from({ length: count }, (_, index) => ({ position, ordinal: index + 1 }));
  });

  if (fixedTeams !== null) {
    return (["a", "b"] as const).flatMap((team) => {
      const teamSlots = slots(team);
      const side = candidates.filter((candidate) => fixedTeams.get(candidate.playerId) === team);
      const starters = earliestConfirmations(
        side,
        squadSidesGrow ? sideLimit(side)
          : oneSideGrows ? sideLimit(side) : teamSlots.length,
      );
      return assignLineupSide(starters, team);
    }).sort((left, right) => left.playerId.localeCompare(right.playerId));
  }

  throw new Error("A fixed-side formation must be filled by its persisted teams");
}

/** One side's rating strength, as both the total the solver optimises and the per-head figure people read. */
export type TeamStrength = {
  size: number;
  /** Sum of ratings. This is the quantity `proposal` balances. */
  total: number;
  /** `total / size`, or `null` for an empty side. What a person compares when they eyeball a lineup. */
  average: number | null;
};

export type LineupBalance = {
  a: TeamStrength;
  b: TeamStrength;
  /** `|totalA - totalB|` — how far from balanced the split actually landed, in the solver's own terms. */
  ratingGap: number;
  /** `|sizeA - sizeB|`. Non-zero means the two readings below genuinely disagree. */
  sizeGap: number;
  /**
   * Whether equal-ish totals are deliberately leaving the shorter side stronger per player.
   * True exactly when the sides differ in size — see the decision note on `lineupBalance`.
   */
  unevenSides: boolean;
};

/**
 * **What "balanced" means when the sides are not the same size — CV-168, decided here.**
 *
 * **Owner, on a nine-player match:** *"by ratings this doesn't seem like a balanced lineup?"*
 *
 * ```
 * white  n=4  84 90 86 88     sum 348  avg 87.0
 * green  n=5  78 76 80 82 80  sum 396  avg 79.2
 * ```
 *
 * ### The metric stays as the sum, and this is the argument
 *
 * **Equal sums across uneven sides deliberately leaves the shorter side stronger per player, and
 * that is the correct handicap rather than a side effect.** Four players who must cover the same
 * pitch as five need to be individually better; anyone who has picked teams in a park does this by
 * instinct. Balancing *averages* would do the opposite — it would move good players off the short
 * side and hand the extra body to a side that was already even per head.
 *
 * ### The reported split is not a solver failure, and no metric could improve it
 *
 * I enumerated all 126 four/five splits of those nine ratings. **The smallest achievable sum gap is
 * 48 and the solver achieved 48**, because 348 is the largest total any four of them can reach —
 * **the four best players are already together on the short side.** That is the most compensation
 * the roster physically allows. A different cost function cannot rearrange this into something
 * better; it can only describe it differently.
 *
 * ### So the defect is the claim, not the arithmetic
 *
 * The lineup was presented as balanced with no indication that the closest available split still
 * left a 48-point gap and an extra player on one side. **An algorithm that silently presents its
 * least-bad attempt as "balanced" is the actual complaint**, and this function is what lets the UI
 * stop doing that: it reports both readings — the total the solver optimised and the per-head
 * figure the owner was computing by hand — and says plainly when the sides are uneven.
 *
 * **Deliberately not a verdict.** It returns numbers rather than a `isBalanced` boolean, because
 * any threshold would be invented here and then read as fact. What counts as too lopsided is a
 * judgement for whoever is looking at the teams.
 *
 * **Deliberately not enumerating.** Proving a split optimal is exponential and fine for nine
 * players, not for twenty-two; this reports what was achieved and never claims it was the best
 * possible.
 */
export function lineupBalance(
  entries: readonly { team: Team; rating: number | null }[],
): LineupBalance {
  const strength = (team: Team): TeamStrength => {
    const side = entries.filter((entry) => entry.team === team);
    const total = side.reduce((sum, entry) => sum + (entry.rating ?? START_RATING), 0);
    return { size: side.length, total, average: side.length === 0 ? null : total / side.length };
  };
  const a = strength("a");
  const b = strength("b");
  return {
    a,
    b,
    ratingGap: Math.abs(a.total - b.total),
    sizeGap: Math.abs(a.size - b.size),
    unevenSides: a.size !== b.size,
  };
}

/**
 * Which side is a player down, or `null` when the sides are even — CV-173.
 *
 * **Extracted rather than left inline in the screen, deliberately.** The lineup screen cannot be
 * rendered by this project's test setup, so logic living inside it can only be pinned by a source
 * guard — and five of those have now gone red on harmless refactors or turned out to be dead. A
 * pure function is the answer the codebase already reaches for elsewhere (`RosterRow` documents
 * exactly this), and it costs one export.
 *
 * **`null` rather than a default side**, so a caller cannot render "X is a player short" about a
 * team that is not.
 */
export function shorterTeam(balance: LineupBalance): Team | null {
  if (!balance.unevenSides) return null;
  return balance.a.size < balance.b.size ? "a" : "b";
}

/**
 * The one sentence the lineup screen shows about an uneven split — CV-173, third attempt.
 *
 * **Returns the rendered string, not a classification, and that is the point of this revision.**
 * The two previous rounds each shipped a false sentence while their tests passed, because the tests
 * asserted a `kind` and never the words a person reads. Round one claimed the short side carried the
 * higher average — false as soon as somebody dragged players about, since CV-73 keeps manual
 * placements. Round two folded *equal* into *lower*, so a 2-v-3 of players all rated 80 rendered
 * *"has the lower average"* over two averages of exactly 80. **Same defect, one boundary over.**
 *
 * **So it no longer ranks the averages at all.** The owner's complaint was that two averages side by
 * side invite the wrong reading; **naming the handicap answers that, and ranking them is an extra
 * claim nobody asked for** — and it is precisely the claim that keeps turning out false.
 *
 * Everything it says is true in every arrangement the screen can reach:
 *
 * - *"X is a player short"* — true by construction; `shorterTeam` returns `null` otherwise.
 * - *"Lineups are balanced by total rating"* — describes what `balanceLineup` optimises. It is a
 *   statement about the rule, **not a claim that this arrangement follows it**, which matters
 *   because the editor lets somebody override it.
 * - *"so sides can differ per head"* — *can*, not *does*. Equal totals across unequal sizes must
 *   produce different averages; that is the arithmetic the owner was reading as unfairness.
 *
 * `labelFor` is passed in because the team's name is a display concern — the shared package has no
 * business knowing that team `a` is called White today.
 */
export function unevenSidesNote(
  balance: LineupBalance,
  labelFor: (team: Team) => string,
): string | null {
  const short = shorterTeam(balance);
  if (short === null) return null;
  return `${labelFor(short)} is a player short. Lineups are balanced by total rating, so sides can differ per head.`;
}
