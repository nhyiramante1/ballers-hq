import { describe, expect, it } from "vitest";

import {
  extendManualLineup,
  assignLineupSide,
  balanceLineup,
  fillLineupFormation,
  lineupMarkerCoordinates,
  lineupMarkerX,
  lineupMarkerY,
  lineupBalance,
  lineupRosterIsStale,
  shorterTeam,
  unevenSidesNote,
  lineupSlots,
  type LineupCandidate,
  type LineupMarker,
} from "./index";

describe("assignLineupSide", () => {
  it("assigns positions without changing the persisted squad team", () => {
    const assignments = assignLineupSide([
      player("keeper", 40, ["gk"]),
      player("forward", 99, ["fwd"]),
      player("defender", 80, ["def"]),
    ], "b");

    expect(assignments.every((row) => row.team === "b")).toBe(true);
    expect(assignments.find((row) => row.playerId === "keeper")?.slot.position).toBe("gk");
    expect(new Set(assignments.map((row) => `${row.slot.position}:${row.slot.ordinal}`)).size)
      .toBe(assignments.length);
  });

  it("now keeps all seven on primary lines instead of forcing two secondary choices", () => {
    const assignments = assignLineupSide([
      player("Danny", 80, ["fwd"]),
      player("Theo", 80, ["mid", "fwd"]),
      player("Marcus", 80, ["mid"]),
      player("Jonah", 80, ["def", "mid"]),
      player("Sam", 80, ["def"]),
      player("Andre", 80, ["def"]),
      player("Ellis", 80, ["gk"]),
    ], "a");
    const positions = Object.fromEntries(assignments.map((row) => [row.playerId, row.slot.position]));

    expect(positions).toEqual({
      Andre: "def",
      Danny: "fwd",
      Ellis: "gk",
      Jonah: "def",
      Marcus: "mid",
      Sam: "def",
      Theo: "mid",
    });
  });

  it("places a small set of exact specialists at zero displacement", () => {
    const assignments = assignLineupSide([
      player("forward", 80, ["fwd"]),
      player("keeper", 80, ["gk"]),
      player("midfielder", 80, ["mid"]),
      player("defender", 80, ["def"]),
    ], "b");

    expect(Object.fromEntries(assignments.map((row) => [row.playerId, row.slot.position]))).toEqual({
      defender: "def",
      forward: "fwd",
      keeper: "gk",
      midfielder: "mid",
    });
  });

  it("breaks an all-neutral tie by player id and canonical slot order", () => {
    const candidates = [player("charlie", 80), player("alpha", 80), player("bravo", 80)];
    const forward = assignLineupSide(candidates, "a");
    const reversed = assignLineupSide([...candidates].reverse(), "a");

    expect(forward).toEqual(reversed);
    expect(forward).toEqual([
      { playerId: "alpha", team: "a", slot: { position: "def", ordinal: 1 } },
      { playerId: "bravo", team: "a", slot: { position: "mid", ordinal: 1 } },
      { playerId: "charlie", team: "a", slot: { position: "fwd", ordinal: 1 } },
    ]);
  });
});

// Large rosters take about a second alone and several under full-suite load; they assert correctness, not speed.
describe("ordinary match reachability at the existing create contract", { timeout: 30_000 }, () => {
  it("can generate a 34-player ordinary lineup when maxPlayers permits 40", () => {
    const roster = Array.from({ length: 34 }, (_, index) =>
      player(`ordinary-${index.toString().padStart(2, "0")}`, 80, index % 4 === 0 ? ["gk"] : []));
    const assignments = balanceLineup(roster);
    expect(assignments).toHaveLength(roster.length);
    expect(new Set(assignments.map(row => row.playerId)).size).toBe(roster.length);
    expect(Math.abs(assignments.filter(row => row.team === "a").length -
      assignments.filter(row => row.team === "b").length)).toBeLessThanOrEqual(1);
  });

  it("generates the contract's 40-player ordinary maximum without dropping a slot", () => {
    const roster = Array.from({ length: 40 }, (_, index) =>
      player(`maximum-${index.toString().padStart(2, "0")}`, 60 + index % 30,
        index % 7 === 0 ? ["gk"] : index % 3 === 0 ? ["def", "mid"] : ["fwd"]));
    const assignments = balanceLineup(roster);
    expect(assignments).toHaveLength(40);
    expect(new Set(assignments.map(row => row.playerId)).size).toBe(40);
    expect(assignments.filter(row => row.team === "a")).toHaveLength(20);
    expect(assignments.filter(row => row.team === "b")).toHaveLength(20);
    for (const team of ["a", "b"] as const) {
      const slots = assignments.filter(row => row.team === team).map(row =>
        `${row.slot.position}:${row.slot.ordinal}`);
      expect(new Set(slots).size).toBe(20);
    }
  });
});

describe("persisted squad side reachability", () => {
  it.each(["a", "b"] as const)("can assign 17 confirmed players on the %s chair", team => {
    const roster = Array.from({ length: 17 }, (_, index) =>
      player(`${team}-member-${index.toString().padStart(2, "0")}`, 80, index === 0 ? ["gk"] : []));
    const assignments = assignLineupSide(roster, team);
    expect(assignments).toHaveLength(17);
    expect(assignments.every(row => row.team === team)).toBe(true);
  });
});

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

  it("uses the whole pitch without inventing a goalkeeper", () => {
    expect(lineupSlots(1, false)).toEqual([{ position: "mid", ordinal: 1 }]);
    expect(lineupSlots(2, false)).toEqual([
      { position: "def", ordinal: 1 },
      { position: "fwd", ordinal: 1 },
    ]);
    expect(lineupSlots(3, false)).toEqual([
      { position: "def", ordinal: 1 },
      { position: "mid", ordinal: 1 },
      { position: "fwd", ordinal: 1 },
    ]);
  });
});

describe("lineupRosterIsStale", () => {
  it("allows eligible bench players but rejects an ineligible player on the pitch", () => {
    expect(lineupRosterIsStale(["one", "two"], ["two", "one"])).toBe(false);
    expect(lineupRosterIsStale(["one", "two"], ["one", "three"])).toBe(true);
    expect(lineupRosterIsStale(["one", "two"], ["one"])).toBe(false);
  });
});

describe("fillLineupFormation", () => {
  const candidate = (playerId: string, confirmedAt: string, positions: LineupCandidate["positions"] = []) => ({
    playerId, confirmedAt, rating: 80, positions,
  });

  it("fills the existing slots with the earliest confirmations and benches the latest", () => {
    const formation = [
      { playerId: "old-one", team: "a" as const, slot: { position: "gk" as const, ordinal: 1 } },
      { playerId: "old-two", team: "a" as const, slot: { position: "def" as const, ordinal: 1 } },
    ];
    const candidates = [
      candidate("latest", "2026-09-22T12:03:00.000Z", ["fwd"]),
      candidate("first", "2026-09-22T12:01:00.000Z", ["gk"]),
      candidate("second", "2026-09-22T12:02:00.000Z", ["def"]),
    ];
    const fixed = new Map(candidates.map((row) => [row.playerId, "a" as const]));

    const generated = fillLineupFormation(candidates, formation, fixed);

    expect(generated.map((row) => row.playerId).sort()).toEqual(["first", "second"]);
    expect(generated.find((row) => row.playerId === "first")?.slot.position).toBe("gk");
    expect(generated.find((row) => row.playerId === "second")?.slot.position).toBe("def");
  });

  it("grows a one-side off-app lineup past its first formation, up to max (owner, 2026-09-30)", () => {
    const formation = [
      { playerId: "ose", team: "a" as const, slot: { position: "def" as const, ordinal: 1 } },
      { playerId: "ian", team: "a" as const, slot: { position: "mid" as const, ordinal: 1 } },
      { playerId: "nhyira", team: "a" as const, slot: { position: "fwd" as const, ordinal: 1 } },
    ];
    const candidates = ["ose", "ian", "nhyira", "four", "five", "six", "seven"]
      .map((id, index) => candidate(id, `2026-09-30T1${index}:00:00.000Z`));
    const fixed = new Map(candidates.map((row) => [row.playerId, "a" as const]));

    expect(fillLineupFormation(candidates, formation, fixed, 14, true)).toHaveLength(7);
    expect(fillLineupFormation(candidates, formation, fixed, 5, true).map((row) => row.playerId).sort())
      .toEqual(["five", "four", "ian", "nhyira", "ose"]);
    expect(fillLineupFormation(candidates, null, fixed, 5, true).map((row) => row.playerId).sort())
      .toEqual(["five", "four", "ian", "nhyira", "ose"]);
    // A squad side keeps its existing capacity.
    expect(fillLineupFormation(candidates, formation, fixed, 14)).toHaveLength(3);
  });

  it("keeps first-generation behaviour and places everybody", () => {
    const candidates = [
      candidate("one", "2026-09-22T12:01:00.000Z"),
      candidate("two", "2026-09-22T12:02:00.000Z"),
      candidate("three", "2026-09-22T12:03:00.000Z"),
    ];
    expect(fillLineupFormation(candidates, null, null)).toHaveLength(3);
  });

  it("places today's three across outfield lines when nobody lists goalkeeper", () => {
    const candidates = [
      candidate("ose", "2026-09-22T12:01:00.000Z", ["def"]),
      candidate("ian", "2026-09-22T12:02:00.000Z", ["fwd", "mid"]),
      candidate("nhyira", "2026-09-22T12:03:00.000Z", ["fwd"]),
    ];

    const generated = fillLineupFormation(candidates, null, null);

    expect(Object.fromEntries(generated.map((row) => [row.playerId, row.slot.position]))).toEqual({
      ian: "fwd",
      nhyira: "fwd",
      ose: "def",
    });
    expect(generated.some((row) => row.slot.position === "gk")).toBe(false);
  });

  it("keeps exactly one goalkeeper slot on a side with a listed keeper", () => {
    const generated = assignLineupSide([
      player("keeper", 80, ["gk"]),
      player("outfield-one", 80, ["def"]),
      player("outfield-two", 80, ["fwd"]),
    ], "a");
    expect(generated.filter((row) => row.slot.position === "gk")).toHaveLength(1);
    expect(generated.find((row) => row.playerId === "keeper")?.slot.position).toBe("gk");
  });

  it("moves a listed keeper into goal when refilling a hand-arranged lineup", () => {
    const candidates = [
      candidate("keeper", "2026-09-22T12:01:00.000Z", ["gk", "mid"]),
      candidate("outfield", "2026-09-22T12:02:00.000Z", ["def"]),
      candidate("other-a", "2026-09-22T12:03:00.000Z", ["def"]),
      candidate("other-b", "2026-09-22T12:04:00.000Z", ["fwd"]),
    ];
    const manual = [
      { playerId: "keeper", team: "a" as const, slot: { position: "mid" as const, ordinal: 1 } },
      { playerId: "outfield", team: "a" as const, slot: { position: "gk" as const, ordinal: 1 } },
      { playerId: "other-a", team: "b" as const, slot: { position: "def" as const, ordinal: 1 } },
      { playerId: "other-b", team: "b" as const, slot: { position: "fwd" as const, ordinal: 1 } },
    ];

    const refilled = fillLineupFormation(candidates, manual, null);

    expect(refilled.find((row) => row.playerId === "keeper")?.slot.position).toBe("gk");
    expect(refilled.find((row) => row.playerId === "outfield")?.slot.position).not.toBe("gk");
  });

  it("leaves formation slots empty when fewer players remain confirmed", () => {
    const formation = [
      { playerId: "old-one", team: "a" as const, slot: { position: "gk" as const, ordinal: 1 } },
      { playerId: "old-two", team: "a" as const, slot: { position: "def" as const, ordinal: 1 } },
    ];
    const candidates = [candidate("remaining", "2026-09-22T12:01:00.000Z", ["gk"])];

    expect(fillLineupFormation(candidates, formation, new Map([["remaining", "a" as const]]))).toEqual([
      { playerId: "remaining", team: "a", slot: { position: "gk", ordinal: 1 } },
    ]);
  });

  it("closes an ordinal gap when a former slot occupant is no longer on the roster", () => {
    const formation = [
      { playerId: "departed", team: "a" as const, slot: { position: "def" as const, ordinal: 2 } },
    ];
    const candidates = [candidate("remaining", "2026-09-22T12:01:00.000Z", ["def"])];

    expect(fillLineupFormation(candidates, formation, new Map([["remaining", "a" as const]]))).toEqual([
      { playerId: "remaining", team: "a", slot: { position: "def", ordinal: 1 } },
    ]);
  });

  it("grows the pitch with the roster up to max and benches only the latest confirmations", () => {
    const roster = Array.from({ length: 13 }, (_, index) => candidate(
      `p${String(index + 1).padStart(2, "0")}`,
      `2026-09-22T12:${String(index + 1).padStart(2, "0")}:00.000Z`,
    ));

    const five = fillLineupFormation(roster.slice(0, 5), null, null, 11);
    const ten = fillLineupFormation(roster.slice(0, 10), five, null, 11);
    const eleven = fillLineupFormation(roster.slice(0, 11), ten, null, 11);
    const thirteen = fillLineupFormation(roster, eleven, null, 11);

    expect([five.length, ten.length, eleven.length, thirteen.length]).toEqual([5, 10, 11, 11]);
    expect(thirteen.map((row) => row.playerId).sort()).toEqual(
      roster.slice(0, 11).map((row) => row.playerId).sort(),
    );
    expect(Math.abs(
      thirteen.filter((row) => row.team === "a").length -
      thirteen.filter((row) => row.team === "b").length,
    )).toBeLessThanOrEqual(1);
  });

  it("automatically leaves three of thirteen confirmations on the bench for five-a-side", () => {
    const roster = Array.from({ length: 13 }, (_, i) => candidate(`p${i + 1}`, new Date(Date.UTC(2026, 9, 19, 12, i)).toISOString()));
    const generated = fillLineupFormation(roster, null, null, 10);
    expect(generated).toHaveLength(10);
    expect(generated.filter(p => p.team === 'a')).toHaveLength(5);
    expect(generated.filter(p => p.team === 'b')).toHaveLength(5);
    expect(roster.filter(p => !generated.some(a => a.playerId === p.playerId)).map(p => p.playerId)).toEqual(['p11', 'p12', 'p13']);
  });

  it("keeps valid hand-arranged slots while an ordinary pitch grows", () => {
    const firstFive = Array.from({ length: 5 }, (_, index) => candidate(
      `p${index + 1}`,
      `2026-09-22T12:0${index + 1}:00.000Z`,
      index === 0 || index === 3 ? ["gk"] : [],
    ));
    const manual = [
      { playerId: "p1", team: "a" as const, slot: { position: "gk" as const, ordinal: 1 } },
      { playerId: "p2", team: "a" as const, slot: { position: "def" as const, ordinal: 1 } },
      { playerId: "p3", team: "a" as const, slot: { position: "mid" as const, ordinal: 1 } },
      { playerId: "p4", team: "b" as const, slot: { position: "gk" as const, ordinal: 1 } },
      { playerId: "p5", team: "b" as const, slot: { position: "mid" as const, ordinal: 1 } },
    ];
    const grownRoster = [...firstFive, ...Array.from({ length: 5 }, (_, index) => candidate(
      `p${index + 6}`,
      `2026-09-22T12:${String(index + 6).padStart(2, "0")}:00.000Z`,
    ))];

    const grown = fillLineupFormation(grownRoster, manual, null, 11);

    expect(grown).toHaveLength(10);
    for (const placed of manual) expect(grown).toContainEqual(placed);
  });

  it("promotes the earliest bench player when a starter drops and has no cap when max is absent", () => {
    const roster = Array.from({ length: 13 }, (_, index) => candidate(
      `p${String(index + 1).padStart(2, "0")}`,
      `2026-09-22T12:${String(index + 1).padStart(2, "0")}:00.000Z`,
    ));
    const capped = fillLineupFormation(roster, null, null, 11);
    const afterDrop = fillLineupFormation(roster.filter((row) => row.playerId !== "p03"), capped, null, 11);

    expect(afterDrop.some((row) => row.playerId === "p12")).toBe(true);
    expect(afterDrop.some((row) => row.playerId === "p13")).toBe(false);
    expect(fillLineupFormation(roster, null, null)).toHaveLength(13);
  });

  it("grows each squad independently to half the match cap and promotes only its own earliest bench", () => {
    const home = Array.from({ length: 5 }, (_, index) => candidate(
      `home-${index + 1}`, `2026-09-22T12:0${index + 1}:00.000Z`,
    ));
    const away = Array.from({ length: 4 }, (_, index) => candidate(
      `away-${index + 1}`, `2026-09-22T12:1${index + 1}:00.000Z`,
    ));
    const teams = new Map([...home.map(row => [row.playerId, "a" as const] as const),
      ...away.map(row => [row.playerId, "b" as const] as const)]);

    const first = fillLineupFormation([...home, ...away], null, teams, 7, false, true);
    expect(first.filter(row => row.team === "a").map(row => row.playerId)).toHaveLength(3);
    expect(first.filter(row => row.team === "b").map(row => row.playerId)).toHaveLength(3);
    expect(first.some(row => row.playerId === "home-4")).toBe(false);
    expect(first.some(row => row.playerId === "away-4")).toBe(false);

    const afterHomeDrop = fillLineupFormation(
      [...home.filter(row => row.playerId !== "home-2"), ...away], first, teams, 7, false, true,
    );
    expect(afterHomeDrop.some(row => row.playerId === "home-4")).toBe(true);
    expect(afterHomeDrop.some(row => row.playerId === "away-4")).toBe(false);
    expect(afterHomeDrop.filter(row => row.team === "b").map(row => row.playerId).sort())
      .toEqual(first.filter(row => row.team === "b").map(row => row.playerId).sort());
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

  it("uses def, mid and fwd when a three-player side has no listed keeper", () => {
    const assignments = balanceLineup([
      player("striker-a", 80, ["fwd"]),
      player("mid-a", 80, ["mid"]),
      player("def-a", 80, ["def"]),
      player("striker-b", 80, ["fwd"]),
      player("mid-b", 80, ["mid"]),
      player("def-b", 80, ["def"]),
    ]);
    const where = (id: string) => assignments.find((a) => a.playerId === id)?.slot.position;

    expect(where("striker-a")).toBe("fwd");
    expect(where("striker-b")).toBe("fwd");
    expect(where("mid-a")).toBe("mid");
    expect(where("mid-b")).toBe("mid");
    expect(where("def-a")).toBe("def");
    expect(where("def-b")).toBe("def");
  });

  it("keeps every three-a-side specialist on their outfield line", () => {
    const assignments = balanceLineup([
      player("striker-a", 80, ["fwd"]),
      player("mid-a", 80, ["mid"]),
      player("def-a", 80, ["def"]),
      player("striker-b", 80, ["fwd"]),
      player("mid-b", 80, ["mid"]),
      player("def-b", 80, ["def"]),
    ]);
    const axis = ["gk", "def", "mid", "fwd"];
    const listed: Record<string, string> = {
      "striker-a": "fwd", "striker-b": "fwd",
      "mid-a": "mid", "mid-b": "mid",
      "def-a": "def", "def-b": "def",
    };
    const worst = Math.max(...assignments.map((a) =>
      Math.abs(axis.indexOf(a.slot.position) - axis.indexOf(listed[a.playerId] ?? "mid"))));

    // Without an invented keeper slot every specialist can stay in their listed line.
    expect(worst).toBe(0);
  });

  it("keeps a primary forward ahead of its declared defensive fallback", () => {
    const assignments = balanceLineup([
      player("declared-def", 80, ["fwd", "def"]),
      player("pure-mid", 80, ["mid"]),
      player("no-preference", 80),
      player("declared-def-2", 80, ["fwd", "def"]),
      player("pure-mid-2", 80, ["mid"]),
      player("no-preference-2", 80),
    ]);
    const where = (id: string) => assignments.find((a) => a.playerId === id)?.slot.position;

    expect(where("declared-def")).toBe("fwd");
    expect(where("declared-def-2")).toBe("fwd");
    expect(where("no-preference")).toBe("def");
    expect(where("no-preference-2")).toBe("def");
  });
});

/**
 * **CV-168. The owner's nine-player match, and the rule decided for it.**
 *
 * *"by ratings this doesn't seem like a balanced lineup?"* — white `n=4` averaging 87.0 against
 * green `n=5` averaging 79.2.
 *
 * **These assert the property, not the arrangement.** Pinning the exact split would freeze today's
 * implementation and fail on any harmless reordering; what has to hold is the *rule*: the solver
 * gets as close to equal totals as the roster permits, and the residual is reported rather than
 * hidden behind the word "balanced".
 */
describe("balance across uneven sides — CV-168", () => {
  // The owner's ratings, exactly.
  const NINE = [84, 90, 86, 88, 78, 76, 80, 82, 80];

  function smallestAchievableGap(ratings: readonly number[], smallSide: number): number {
    const total = ratings.reduce((sum, value) => sum + value, 0);
    let best = Infinity;
    for (let mask = 0; mask < 1 << ratings.length; mask += 1) {
      const chosen = ratings.filter((_, index) => mask & (1 << index));
      if (chosen.length !== smallSide) continue;
      const side = chosen.reduce((sum, value) => sum + value, 0);
      best = Math.min(best, Math.abs(side - (total - side)));
    }
    return best;
  }

  const roster = NINE.map((rating, index) => player(`p${index}`, rating));

  it("reaches the smallest sum gap the roster allows, which is 48 and not zero", () => {
    const assignments = balanceLineup(roster);
    const ratingOf = new Map(roster.map((candidate) => [candidate.playerId, candidate.rating]));
    const balance = lineupBalance(assignments.map((assignment) => ({
      team: assignment.team,
      rating: ratingOf.get(assignment.playerId) ?? null,
    })));

    // Independently enumerated here rather than taken from the brief.
    expect(smallestAchievableGap(NINE, 4)).toBe(48);
    expect(balance.ratingGap).toBe(48);
  });

  /**
   * **The handicap, stated as a rule.** Equal-ish totals across uneven sides must leave the
   * *shorter* side stronger per player — four have to cover what five cover. A change that
   * balanced averages instead would invert this, and this is the assertion that would catch it.
   */
  it("leaves the shorter side stronger per player, which is the point of balancing totals", () => {
    const assignments = balanceLineup(roster);
    const ratingOf = new Map(roster.map((candidate) => [candidate.playerId, candidate.rating]));
    const balance = lineupBalance(assignments.map((assignment) => ({
      team: assignment.team,
      rating: ratingOf.get(assignment.playerId) ?? null,
    })));

    expect(balance.unevenSides).toBe(true);
    expect(balance.sizeGap).toBe(1);
    const shorter = balance.a.size < balance.b.size ? balance.a : balance.b;
    const longer = balance.a.size < balance.b.size ? balance.b : balance.a;
    expect(shorter.average).toBeGreaterThan(longer.average ?? 0);
  });

  it("reports both readings, because they disagree about who is favoured", () => {
    const balance = lineupBalance([
      { team: "a", rating: 84 }, { team: "a", rating: 90 }, { team: "a", rating: 86 }, { team: "a", rating: 88 },
      { team: "b", rating: 78 }, { team: "b", rating: 76 }, { team: "b", rating: 80 },
      { team: "b", rating: 82 }, { team: "b", rating: 80 },
    ]);

    expect(balance.a).toMatchObject({ size: 4, total: 348, average: 87 });
    expect(balance.b).toMatchObject({ size: 5, total: 396 });
    expect(balance.b.average).toBeCloseTo(79.2, 1);
    // By total, b leads. By average, a leads. Both are true, which is why neither is a verdict.
    expect(balance.b.total).toBeGreaterThan(balance.a.total);
    expect(balance.a.average ?? 0).toBeGreaterThan(balance.b.average ?? 0);
  });

  it("treats a guest without a rating as the starting rating rather than a zero", () => {
    const balance = lineupBalance([{ team: "a", rating: null }, { team: "b", rating: 80 }]);

    expect(balance.a.total).toBeGreaterThan(0);
    expect(balance.ratingGap).toBe(Math.abs(balance.a.total - 80));
  });

  it("says sides are even when they are, so the caller does not warn about nothing", () => {
    const balance = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 90 },
      { team: "b", rating: 85 }, { team: "b", rating: 85 },
    ]);

    expect(balance.unevenSides).toBe(false);
    expect(balance.sizeGap).toBe(0);
    expect(balance.ratingGap).toBe(0);
  });
  /**
   * **CV-173.** The owner asked a third time whether a 4-v-5 split was fair. The arithmetic was
   * already the best available; the screen named *"uneven sides"* and left the reader to work out
   * which side that meant. Naming the short team is what connects the sentence to the number.
   */
  it("names the side that is a player down", () => {
    const fourVsFive = lineupBalance([
      { team: "a", rating: 84 }, { team: "a", rating: 90 }, { team: "a", rating: 86 }, { team: "a", rating: 88 },
      { team: "b", rating: 78 }, { team: "b", rating: 76 }, { team: "b", rating: 80 },
      { team: "b", rating: 82 }, { team: "b", rating: 80 },
    ]);

    expect(shorterTeam(fourVsFive)).toBe("a");
  });

  it("names it from either direction, so the copy cannot be hard-coded to one side", () => {
    const bIsShort = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 80 }, { team: "a", rating: 80 },
      { team: "b", rating: 80 }, { team: "b", rating: 80 },
    ]);

    expect(shorterTeam(bIsShort)).toBe("b");
  });

  /**
   * **`null`, not a default side.** A caller that rendered "X is a player short" whenever the sides
   * were even would be making a claim about a team that is not short — the exact class of wrong
   * statement this item exists to remove.
   */
  it("returns null when the sides are even, so nothing is claimed about either", () => {
    const even = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 90 },
      { team: "b", rating: 85 }, { team: "b", rating: 85 },
    ]);

    expect(shorterTeam(even)).toBeNull();
  });
  /**
   * **CV-173, third attempt. These pin the sentence, which is what the previous two did not.**
   *
   * Both earlier rounds passed their own tests and still rendered something false, because they
   * asserted a classification (`kind`) and never the words. **The string is the thing a person
   * reads, so the string is the thing under test.** Every arrangement below is one the editor can
   * actually reach — CV-73 keeps manual placements, so the solver's intent is no guide.
   */
  const label = (team: "a" | "b") => (team === "a" ? "White" : "Green");
  const SENTENCE = "White is a player short. Lineups are balanced by total rating, so sides can differ per head.";

  it("says the same true thing when the short side is stronger per head", () => {
    const solverShaped = lineupBalance([
      { team: "a", rating: 84 }, { team: "a", rating: 90 }, { team: "a", rating: 86 }, { team: "a", rating: 88 },
      { team: "b", rating: 78 }, { team: "b", rating: 76 }, { team: "b", rating: 80 },
      { team: "b", rating: 82 }, { team: "b", rating: 80 },
    ]);

    expect(unevenSidesNote(solverShaped, label)).toBe(SENTENCE);
  });

  /** Round one's defect: a manual split where the short side is the weaker one. */
  it("says the same true thing when the short side is weaker per head", () => {
    const manual = lineupBalance([
      { team: "a", rating: 50 }, { team: "a", rating: 50 },
      { team: "b", rating: 90 }, { team: "b", rating: 90 }, { team: "b", rating: 90 },
    ]);

    expect(unevenSidesNote(manual, label)).toBe(SENTENCE);
  });

  /**
   * **Round two's defect, at the boundary that produced it.** Averages of exactly 80 and 80 — the
   * previous version rendered *"has the lower average"* here. The sentence no longer ranks them, so
   * there is no boundary left to get wrong.
   */
  it("says the same true thing when the averages are equal", () => {
    const equal = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 80 },
      { team: "b", rating: 80 }, { team: "b", rating: 80 }, { team: "b", rating: 80 },
    ]);

    expect(equal.a.average).toBe(equal.b.average);
    expect(unevenSidesNote(equal, label)).toBe(SENTENCE);
    expect(unevenSidesNote(equal, label)).not.toContain("lower");
    expect(unevenSidesNote(equal, label)).not.toContain("higher");
  });

  it("names whichever side is short, so the copy is not hard-coded to one team", () => {
    const greenIsShort = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 80 }, { team: "a", rating: 80 },
      { team: "b", rating: 80 }, { team: "b", rating: 80 },
    ]);

    expect(unevenSidesNote(greenIsShort, label)).toContain("Green is a player short");
  });

  it("says nothing at all when the sides are even", () => {
    const even = lineupBalance([
      { team: "a", rating: 80 }, { team: "a", rating: 90 },
      { team: "b", rating: 85 }, { team: "b", rating: 85 },
    ]);

    expect(unevenSidesNote(even, label)).toBeNull();
  });

  /** An empty side is still an uneven side, and the sentence stays true without an average. */
  it("still says only what is true when one side has nobody to average", () => {
    const oneSided = lineupBalance([{ team: "b", rating: 80 }]);

    expect(unevenSidesNote(oneSided, label)).toContain("is a player short");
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

/** Owner, 2026-09-15: on the demo hero a def/mid player stood in attack while a mid/fwd player sat in midfield. */
describe("unlisted positions lose to listed ones", () => {
  /**
   * Codex OG's P1: with names as ids, "jonah" sorted before "theo" and the tie-break alone produced the
   * right answer, so the old cost passed too. Both id orders must give the same placement.
   */
  it.each([
    { theo: "a-theo", jonah: "z-jonah" },
    { theo: "z-theo", jonah: "a-jonah" },
  ])("keeps def/mid and mid/fwd players on their primary lines with a flexible shape ($theo, $jonah)", ({ theo, jonah }) => {
    const candidate = (playerId: string, positions: ("gk" | "def" | "mid" | "fwd")[]) => ({ playerId, rating: 80, positions });
    const slotted = assignLineupSide([
      candidate("m-danny", ["fwd"]), candidate(theo, ["mid", "fwd"]), candidate("m-marcus", ["mid"]),
      candidate(jonah, ["def", "mid"]), candidate("m-sam", ["def"]), candidate("m-andre", ["def"]), candidate("m-ellis", ["gk"]),
    ], "a");
    const at = (id: string) => slotted.find((row) => row.playerId === id)?.slot.position;
    expect(at(jonah)).toBe("def");
    expect(at(theo)).toBe("mid");
    expect(at("m-ellis")).toBe("gk");
  });
});


describe('manual lineup growth',()=>{
  const formation = [
    {playerId:'a',team:'a' as const,slot:{position:'gk' as const,ordinal:1}},
    {playerId:'b',team:'b' as const,slot:{position:'mid' as const,ordinal:1}},
  ];
  const candidates = [
    {...player('a',90,['gk']),confirmedAt:'2026-10-19T10:00Z'},
    {...player('b',60,['mid']),confirmedAt:'2026-10-19T10:01Z'},
    {...player('new',80,['fwd']),confirmedAt:'2026-10-19T10:02Z'},
  ];
  it('picks the lower average on a size tie without changing existing slots',()=>{
    const next=extendManualLineup(candidates,formation,null,14,false);
    expect(next.filter(row=>row.playerId!=='new')).toEqual(formation);
    expect(next.find(row=>row.playerId==='new')).toEqual({playerId:'new',team:'b',slot:{position:'fwd',ordinal:1}});
    expect(formation).toEqual(next.filter(row=>row.playerId!=='new'));
  });
  it('prefers the smaller side over the weaker side',()=>{
    const next=extendManualLineup(candidates,[formation[0]!],null,14,false);
    expect(next.find(row=>row.playerId==='b')?.team).toBe('b');
    expect(next.find(row=>row.playerId==='new')?.team).toBe('b');
  });
  it('leaves overflow and a deliberate bench alone',()=>{
    expect(extendManualLineup(candidates,formation,null,2,false)).toEqual(formation);
    expect(extendManualLineup(candidates,formation,null,14,false,['new'])).toEqual(formation);
  });
  it('keeps squad sides isolated and limits each to half the total',()=>{
    const fixed=new Map([['a','a' as const],['b','b' as const],['new','a' as const]]);
    expect(extendManualLineup(candidates,formation,fixed,2,true)).toEqual(formation);
    expect(extendManualLineup(candidates,formation,fixed,4,true).find(row=>row.playerId==='new')?.team).toBe('a');
  });
  it('does not replace an existing goalkeeper and uses the next preference',()=>{
    const fixed=new Map(candidates.map(row=>[row.playerId,'a' as const]));
    const incoming=candidates.map(row=>row.playerId==='new'?{...row,positions:['gk','def'] as const}:row);
    const next=extendManualLineup(incoming,[formation[0]!],fixed,14,false);
    expect(next.find(row=>row.playerId==='a')).toEqual(formation[0]);
    expect(next.find(row=>row.playerId==='new')?.slot.position).toBe('def');
  });
});
