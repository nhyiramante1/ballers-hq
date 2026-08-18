import { describe, expect, it } from "vitest";

import { orderByMatchEnd } from "./service";

const m = (matchId: string, kickoff: string, durationMin: number) =>
  ({ matchId, kickoffAt: new Date(kickoff), durationMin });

describe("orderByMatchEnd", () => {
  /**
   * **The case that distinguishes CV-61 from what it replaced, and nothing else does.** A long
   * early match and a short later one: `long` kicks off first and ends last, so kickoff order
   * and end order disagree. Every other arrangement gives the same answer under both keys, which
   * is why keying on kickoff looked correct for as long as it did.
   */
  it("orders by when a match ended, not when it started", () => {
    const ordered = orderByMatchEnd([
      m("long", "2026-08-16T10:00:00.000Z", 180),   // ends 13:00
      m("short", "2026-08-16T11:00:00.000Z", 30),   // ends 11:30
    ]);

    expect(ordered.map((row) => row.matchId)).toEqual(["short", "long"]);
  });

  /**
   * Why the key matters at all: the engine keeps the last ten *by position*, so the ordering
   * decides membership rather than merely presentation. Eleven matches, and which one falls out
   * differs between the two keys.
   */
  it("decides which match falls out of a full window", () => {
    const rows = [
      m("long-early", "2026-08-01T10:00:00.000Z", 60 * 24 * 30), // starts first, ends far latest
      ...Array.from({ length: 10 }, (_, i) =>
        m(`filler-${i}`, `2026-08-1${i % 10}T12:00:00.000Z`, 90)),
    ];

    const kept = orderByMatchEnd(rows).slice(-10).map((row) => row.matchId);

    expect(kept).toContain("long-early");
    // Under kickoff keying it would have been the oldest and the first thing dropped.
    expect(orderByMatchEnd(rows)[0]?.matchId).not.toBe("long-early");
  });

  /** Stable for matches ending in the same minute, rather than however the planner returned them. */
  it("breaks ties on match id", () => {
    const ordered = orderByMatchEnd([
      m("b", "2026-08-16T10:00:00.000Z", 90),
      m("a", "2026-08-16T10:00:00.000Z", 90),
    ]);

    expect(ordered.map((row) => row.matchId)).toEqual(["a", "b"]);
  });

  it("does not mutate what it was given", () => {
    const rows = [m("b", "2026-08-16T11:00:00.000Z", 30), m("a", "2026-08-16T10:00:00.000Z", 30)];
    orderByMatchEnd(rows);
    expect(rows.map((row) => row.matchId)).toEqual(["b", "a"]);
  });
});
