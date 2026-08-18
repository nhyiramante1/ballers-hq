import { describe, expect, it } from "vitest";

import { computePlayerRating } from "@campus-ball/shared/rating";

import { orderByMatchEnd, windowRatings } from "./service";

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

describe("windowRatings", () => {
  const row = (matchId: string, score: number) => ({ matchId, score, raterCount: 3 });

  /**
   * **The assertion the database fixtures cannot make — CV-60.** `before` is the window with this
   * match removed, not the live `profiles.rating`. Those two agree for a first rating and agree
   * again whenever a profile is in step with its window, which is every case the existing
   * fixtures build, so the old definition passed a green suite while meaning something else.
   */
  it("computes before from the window without this match", () => {
    const chronological = [row("older", 99), row("current", 50)];

    const { before, after } = windowRatings(chronological, "current");

    expect(before).toBe(computePlayerRating([{ score: 99, raterCount: 3 }]));
    expect(after).toBe(computePlayerRating([
      { score: 99, raterCount: 3 },
      { score: 50, raterCount: 3 },
    ]));
    expect(before).not.toBe(after);
  });

  /**
   * **Consecutive reveals chain by construction**, which is the whole point: row N's `after` and
   * row N+1's `before` are the same window, so a trajectory read in chronological order joins up
   * instead of jumping wherever a reveal happened to fire late.
   */
  it("chains: one match's after is the next match's before", () => {
    const first = [row("a", 99)];
    const second = [row("a", 99), row("b", 50)];

    expect(windowRatings(first, "a").after).toBe(windowRatings(second, "b").before);
  });

  /** A lone match has nothing before it, and the engine's own starting point answers that. */
  it("gives an empty prior window the starting rating", () => {
    expect(windowRatings([row("only", 50)], "only").before).toBe(computePlayerRating([]));
  });
});
