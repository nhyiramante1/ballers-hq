import { describe, expect, it } from "vitest";

import { balanceLineup, lineupRosterIsStale, lineupSlots, type LineupCandidate } from "./index";

function player(playerId: string, rating: number, positions: LineupCandidate["positions"] = []): LineupCandidate {
  return { playerId, rating, positions };
}

describe("lineupSlots", () => {
  it("scales a five-a-side formation without duplicate slots", () => {
    const slots = lineupSlots(5);
    expect(slots).toEqual([
      { position: "gk", ordinal: 1 },
      { position: "def", ordinal: 1 },
      { position: "mid", ordinal: 1 },
      { position: "mid", ordinal: 2 },
      { position: "fwd", ordinal: 1 },
    ]);
    expect(new Set(slots.map((slot) => `${slot.position}:${slot.ordinal}`)).size).toBe(5);
  });
});

describe("lineupRosterIsStale", () => {
  it("compares the roster as a set rather than depending on order", () => {
    expect(lineupRosterIsStale(["one", "two"], ["two", "one"])).toBe(false);
    expect(lineupRosterIsStale(["one", "two"], ["one", "three"])).toBe(true);
    expect(lineupRosterIsStale(["one", "two"], ["one"])).toBe(true);
  });
});

describe("balanceLineup", () => {
  const candidates = [
    player("p1", 95, ["fwd"]),
    player("p2", 92, ["gk"]),
    player("p3", 88, ["def"]),
    player("p4", 84, ["mid"]),
    player("p5", 80, ["fwd", "mid"]),
    player("p6", 76, ["gk"]),
    player("p7", 72, ["def"]),
    player("p8", 68, ["mid"]),
    player("p9", 64),
    player("p10", 60),
  ];

  it("is deterministic and does not mutate its candidates", () => {
    const before = candidates.map((candidate) => ({ ...candidate, positions: [...candidate.positions] }));
    expect(balanceLineup(candidates)).toEqual(balanceLineup([...candidates].reverse()));
    expect(candidates).toEqual(before);
  });

  it("places everyone once, keeps sides even, and gives each side one keeper slot", () => {
    const assignments = balanceLineup(candidates);
    expect(new Set(assignments.map((assignment) => assignment.playerId)).size).toBe(candidates.length);
    expect(assignments.filter((assignment) => assignment.team === "a")).toHaveLength(5);
    expect(assignments.filter((assignment) => assignment.team === "b")).toHaveLength(5);
    for (const team of ["a", "b"] as const) {
      expect(assignments.filter((assignment) => assignment.team === team && assignment.slot.position === "gk"))
        .toHaveLength(1);
      const keys = assignments.filter((assignment) => assignment.team === team)
        .map((assignment) => `${assignment.slot.position}:${assignment.slot.ordinal}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(assignments.filter((assignment) => assignment.slot.position === "gk")
      .map((assignment) => assignment.playerId).sort()).toEqual(["p2", "p6"]);
    const rating = new Map(candidates.map((candidate) => [candidate.playerId, candidate.rating ?? 80]));
    const totals = (["a", "b"] as const).map((team) => assignments
      .filter((assignment) => assignment.team === team)
      .reduce((total, assignment) => total + (rating.get(assignment.playerId) ?? 80), 0));
    expect(Math.abs((totals[0] ?? 0) - (totals[1] ?? 0))).toBeLessThanOrEqual(10);
  });

  it("uses a one-player size difference for an odd roster", () => {
    const assignments = balanceLineup(candidates.slice(0, 9));
    const sizes = ["a", "b"].map((team) => assignments.filter((row) => row.team === team).length);
    expect(Math.abs((sizes[0] ?? 0) - (sizes[1] ?? 0))).toBe(1);
  });

  it("uses the starting rating for guests without inventing a preference", () => {
    const assignments = balanceLineup([
      player("member", 80, ["gk"]),
      { playerId: "guest", rating: null, positions: [] },
    ]);
    expect(assignments.map((assignment) => assignment.playerId).sort()).toEqual(["guest", "member"]);
  });
});
