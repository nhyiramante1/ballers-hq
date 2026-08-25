import type { LineupAssignment, LineupSlot } from "../contract";
import { START_RATING, type Position, type Team } from "../types";

export type LineupCandidate = {
  playerId: string;
  rating: number | null;
  /** Primary first, secondary second. Empty means neutral, not bad at every position. */
  positions: readonly Position[];
};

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
): boolean {
  const eligible = new Set(eligiblePlayerIds);
  const assigned = new Set(assignedPlayerIds);
  return eligible.size !== assigned.size || [...eligible].some((id) => !assigned.has(id));
}

function playerRating(player: LineupCandidate): number {
  return player.rating ?? START_RATING;
}

function preferenceCost(player: LineupCandidate, position: Position): number {
  if (player.positions.length === 0) return 1;
  if (player.positions[0] === position) return 0;
  if (player.positions[1] === position) return 1;
  return 3;
}

/** A formation that scales from tiny-sided games without fixing the product to 4-3-3. */
export function lineupSlots(teamSize: number): LineupSlot[] {
  if (teamSize <= 0) return [];
  const counts: Record<Position, number> = { gk: 1, def: 0, mid: 0, fwd: 0 };
  for (let index = 0; index < teamSize - 1; index += 1) {
    const position = OUTFIELD_ORDER[index % OUTFIELD_ORDER.length];
    if (position) counts[position] += 1;
  }
  return (["gk", "def", "mid", "fwd"] as const).flatMap((position) =>
    Array.from({ length: counts[position] }, (_, index) => ({
      position,
      ordinal: index + 1,
    })),
  );
}

function slotTeam(players: readonly LineupCandidate[], team: Team): SlottedTeam {
  const remaining = lineupSlots(players.length);
  const ordered = [...players].sort((left, right) => {
    const leftCosts = remaining.map((slot) => preferenceCost(left, slot.position));
    const rightCosts = remaining.map((slot) => preferenceCost(right, slot.position));
    const leftConstraint = Math.max(...leftCosts) - Math.min(...leftCosts);
    const rightConstraint = Math.max(...rightCosts) - Math.min(...rightCosts);
    return rightConstraint - leftConstraint || left.playerId.localeCompare(right.playerId);
  });
  const assignments: LineupAssignment[] = [];
  for (const player of ordered) {
    let bestIndex = 0;
    for (let index = 1; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      const best = remaining[bestIndex];
      if (candidate && best && preferenceCost(player, candidate.position) < preferenceCost(player, best.position)) {
        bestIndex = index;
      }
    }
    const [slot] = remaining.splice(bestIndex, 1);
    if (!slot) continue;
    assignments.push({ playerId: player.playerId, team, slot });
  }

  // A bounded swap pass repairs the common greedy failure without introducing a solver.
  for (let pass = 0; pass < assignments.length; pass += 1) {
    let changed = false;
    for (let leftIndex = 0; leftIndex < assignments.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < assignments.length; rightIndex += 1) {
        const left = assignments[leftIndex];
        const right = assignments[rightIndex];
        if (!left || !right) continue;
        const leftPlayer = players.find((player) => player.playerId === left.playerId);
        const rightPlayer = players.find((player) => player.playerId === right.playerId);
        if (!leftPlayer || !rightPlayer) continue;
        const before = preferenceCost(leftPlayer, left.slot.position) + preferenceCost(rightPlayer, right.slot.position);
        const after = preferenceCost(leftPlayer, right.slot.position) + preferenceCost(rightPlayer, left.slot.position);
        if (after < before) {
          const leftSlot = left.slot;
          left.slot = right.slot;
          right.slot = leftSlot;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  return {
    assignments,
    preferenceCost: assignments.reduce((total, assignment) => {
      const player = players.find((candidate) => candidate.playerId === assignment.playerId);
      return total + (player ? preferenceCost(player, assignment.slot.position) : 0);
    }, 0),
  };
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
