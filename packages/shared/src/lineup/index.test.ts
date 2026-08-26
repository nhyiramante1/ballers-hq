import { describe, expect, it } from "vitest";

import {
  balanceLineup,
  lineupMarkerCoordinates,
  lineupMarkerX,
  lineupMarkerY,
  lineupRosterIsStale,
  lineupSlots,
  type LineupCandidate,
  type LineupMarker,
} from "./index";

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

/**
 * **These numbers are the extraction's contract, not preferences.**
 *
 * The marker maths moved out of `formation-pitch.tsx` on 2026-08-26 so mobile and web can share
 * one implementation. The values below are the ones the mobile pitch has been rendering, asserted
 * exactly — an extraction that quietly shifted a marker by a point would otherwise look like a
 * successful refactor and only show up as a formation that no longer lines up with its drop bands.
 */
describe("lineup marker geometry", () => {
  const marker = (id: string, team: LineupMarker["team"], position: LineupMarker["position"], ordinal: number): LineupMarker =>
    ({ id, team, position, ordinal });

  it("centres a lone player on their line rather than offsetting them", () => {
    for (const position of ["gk", "def", "mid", "fwd"] as const) {
      expect(lineupMarkerX(0, 1, position), position).toBe(50);
    }
  });

  it("spreads a pair to each line's own natural width", () => {
    // def is the widest base, mid the narrowest — the measured values, not round numbers.
    expect([lineupMarkerX(0, 2, "def"), lineupMarkerX(1, 2, "def")]).toEqual([26, 74]);
    expect([lineupMarkerX(0, 2, "mid"), lineupMarkerX(1, 2, "mid")]).toEqual([38, 62]);
    expect([lineupMarkerX(0, 2, "fwd"), lineupMarkerX(1, 2, "fwd")]).toEqual([31, 69]);
  });

  it("expands wider rows but never past the 36-point half-width cap", () => {
    const wide = lineupMarkerX(0, 8, "mid");
    expect(wide).toBe(50 - 36);
    expect(lineupMarkerX(7, 8, "mid")).toBe(50 + 36);
  });

  /** Team b holds the upper half; a is its exact mirror. */
  it("mirrors the two sides about the halfway line", () => {
    for (const position of ["gk", "def", "mid", "fwd"] as const) {
      expect(lineupMarkerY("b", position) + lineupMarkerY("a", position), position).toBe(100);
    }
  });

  it("keeps the goalkeeper off its band centre so a roomy marker cannot clip the touchline", () => {
    // 7, not the band centre of 5.5 — the docblock's reasoning, pinned.
    expect(lineupMarkerY("b", "gk")).toBe(7);
    expect(lineupMarkerY("b", "def")).toBe(18);
    expect(lineupMarkerY("b", "mid")).toBe(31);
    expect(lineupMarkerY("b", "fwd")).toBe(43.5);
  });

  it("orders a line by ordinal, not by array order", () => {
    const peers = [marker("second", "b", "def", 2), marker("first", "b", "def", 1)];
    const first = lineupMarkerCoordinates(marker("first", "b", "def", 1), peers);
    const second = lineupMarkerCoordinates(marker("second", "b", "def", 2), peers);
    expect(first.xPercent).toBeLessThan(second.xPercent);
  });

  it("ignores players on the other team or another line when sizing a row", () => {
    const peers = [
      marker("mine", "b", "mid", 1),
      marker("other-team", "a", "mid", 1),
      marker("other-line", "b", "def", 1),
    ];
    // Alone on b/mid despite two other markers present, so it takes the centre.
    expect(lineupMarkerCoordinates(marker("mine", "b", "mid", 1), peers).xPercent).toBe(50);
  });
});
