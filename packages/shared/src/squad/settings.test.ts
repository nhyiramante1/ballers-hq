import { describe, expect, it } from "vitest";
import type { LineupAssignment } from "../contract";
import {
  isSquadThreshold, squadThresholdsSatisfied, squadCreationFitsCapacity,
  squadAcceptanceFitsCapacity, resolveSquadLineupContext, resolveSquadLineupView,
  projectSquadLineupPlayers, mergeAutomaticSquadAssignments,
} from "./settings";

const home = "home";
const away = "away";
const players = (homeCount: number, awayCount: number) => [
  ...Array.from({ length: homeCount }, () => ({ rsvp: "in" as const, isVerified: true, squadId: home })),
  ...Array.from({ length: awayCount }, () => ({ rsvp: "conditional" as const, isVerified: true, squadId: away })),
];
const facts = { homeSquadId: home, awaySquadId: away, accepted: true, minPlayers: 10,
  homeMinPlayers: 5, awayMinPlayers: 5 };

describe("side threshold and capacity boundaries", () => {
  it.each([2, 30])("accepts the explicit integer boundary %s for either side", value => {
    expect(isSquadThreshold(value)).toBe(true);
    expect(squadThresholdsSatisfied({ ...facts, homeMinPlayers: value, awayMinPlayers: value }, players(value, value))).toBe(true);
  });
  it.each([undefined, null, 1, 31, 2.5, NaN, Infinity, "5"])("refuses missing or invalid threshold %s without coercion", value => {
    expect(isSquadThreshold(value)).toBe(false);
  });
  it("does not let a 9–1 combined total satisfy a 5–5 commitment", () => {
    expect(squadThresholdsSatisfied(facts, players(9, 1))).toBe(false);
    expect(squadThresholdsSatisfied({ ...facts, homeMinPlayers: 7, awayMinPlayers: 3 }, players(9, 3))).toBe(true);
  });
  it("makes each side comparison load-bearing and ignores the compatibility total", () => {
    expect(squadThresholdsSatisfied({ ...facts, minPlayers: 1 }, players(4, 5))).toBe(false);
    expect(squadThresholdsSatisfied({ ...facts, minPlayers: 1 }, players(5, 4))).toBe(false);
    expect(squadThresholdsSatisfied({ ...facts, minPlayers: 60 }, players(5, 5))).toBe(true);
  });
  it("does not count unverified guests, out/waitlist rows or unknown persisted sides", () => {
    for (const extra of [
      { rsvp: "in" as const, isVerified: false, squadId: away },
      { rsvp: "out" as const, isVerified: true, squadId: away },
      { rsvp: "waitlist" as const, isVerified: true, squadId: away },
      { rsvp: "in" as const, isVerified: true, squadId: null },
      { rsvp: "in" as const, isVerified: true, squadId: "third" },
    ]) expect(squadThresholdsSatisfied(facts, [...players(5, 4), extra])).toBe(false);
  });
  it("requires acceptance and rejects partial settings instead of falling back", () => {
    expect(squadThresholdsSatisfied({ ...facts, accepted: false }, players(5, 5))).toBe(false);
    expect(squadThresholdsSatisfied({ ...facts, awayMinPlayers: null }, players(5, 5))).toBe(false);
    expect(squadThresholdsSatisfied({ ...facts, homeMinPlayers: null }, players(5, 5))).toBe(false);
  });
  it("retains the legacy combined target and one-confirmed-per-side floor", () => {
    const legacy = { ...facts, homeMinPlayers: null, awayMinPlayers: null };
    expect(squadThresholdsSatisfied(legacy, players(9, 1))).toBe(true);
    expect(squadThresholdsSatisfied(legacy, players(8, 1))).toBe(false);
    expect(squadThresholdsSatisfied(legacy, players(10, 0))).toBe(false);
    expect(squadThresholdsSatisfied(legacy, players(0, 10))).toBe(false);
  });
  it("refuses an impossible creation before the away commitment exists", () => {
    expect(squadCreationFitsCapacity(5, 6)).toBe(false);
    expect(squadCreationFitsCapacity(5, 7)).toBe(true);
    expect(squadCreationFitsCapacity(30, null)).toBe(true);
    expect(squadCreationFitsCapacity(1, null)).toBe(false);
  });
  it("independently rechecks the submitted pair at acceptance", () => {
    expect(squadAcceptanceFitsCapacity(5, 2, 7)).toBe(true);
    expect(squadAcceptanceFitsCapacity(5, 3, 7)).toBe(false);
    expect(squadAcceptanceFitsCapacity(30, 30, null)).toBe(true);
    expect(squadAcceptanceFitsCapacity(5, 31, null)).toBe(false);
  });
});

const context = { homeSquadId: home, awaySquadId: away, rosterSquadId: home,
  activeMemberSquadIds: [home, away], controlledSquadIds: [home, away], operation: "read" as const };

describe("lineup context is separate from immutable roster identity", () => {
  it("defaults a rostered dual controller to home, but honors authorized explicit away", () => {
    expect(resolveSquadLineupContext(context)).toEqual({ ok: true, viewerSquadId: home, selectionNeeded: false });
    expect(resolveSquadLineupContext({ ...context, requestedSquadId: away })).toEqual({ ok: true, viewerSquadId: away, selectionNeeded: false });
    expect(context.rosterSquadId).toBe(home);
  });
  it("rechecks current authority for each operation instead of trusting roster or context", () => {
    expect(resolveSquadLineupContext({ ...context, operation: "write", requestedSquadId: away,
      controlledSquadIds: [home] })).toEqual({ ok: false, reason: "forbidden" });
    expect(resolveSquadLineupContext({ ...context, operation: "write", requestedSquadId: home,
      controlledSquadIds: [] })).toEqual({ ok: false, reason: "forbidden" });
    expect(resolveSquadLineupContext({ ...context, requestedSquadId: away,
      activeMemberSquadIds: [home], controlledSquadIds: [home] })).toEqual({ ok: false, reason: "forbidden" });
  });
  it("keeps an ambiguous old feed neutral but requires a choice for contextual actions", () => {
    const dual = { ...context, rosterSquadId: null };
    expect(resolveSquadLineupContext(dual)).toEqual({ ok: true, viewerSquadId: null, selectionNeeded: true });
    expect(resolveSquadLineupContext({ ...dual, operation: "write" })).toEqual({ ok: false, reason: "selection_required" });
    expect(resolveSquadLineupContext({ ...dual, operation: "preference" })).toEqual({ ok: false, reason: "selection_required" });
  });
  it("allows a retained roster read, not a retained controller write", () => {
    const former = { ...context, activeMemberSquadIds: [], controlledSquadIds: [] };
    expect(resolveSquadLineupContext(former)).toMatchObject({ ok: true, viewerSquadId: home });
    expect(resolveSquadLineupContext({ ...former, operation: "write" })).toEqual({ ok: false, reason: "forbidden" });
  });
  it("does not let a public viewer pick a private context or a stranger perform an action", () => {
    expect(resolveSquadLineupContext({ ...context, publicViewer: true, requestedSquadId: home })).toEqual({ ok: false, reason: "forbidden" });
    expect(resolveSquadLineupContext({ ...context, publicViewer: true })).toEqual({ ok: true, viewerSquadId: null, selectionNeeded: false });
    expect(resolveSquadLineupContext({ ...context, requestedSquadId: "third" })).toEqual({ ok: false, reason: "forbidden" });
    expect(resolveSquadLineupContext({ ...context, rosterSquadId: null, controlledSquadIds: [],
      activeMemberSquadIds: [], operation: "preference" })).toEqual({ ok: false, reason: "forbidden" });
  });
});

describe("directional privacy and preference intersection", () => {
  const base = { homeSquadId: home, awaySquadId: away, viewerSquadId: home,
    homeShares: true, awayShares: true };
  it.each([
    [home, true, true, "both", true, true], [home, false, true, "both", true, true],
    [home, true, false, "ours", true, false], [away, true, true, "both", true, true],
    [away, false, true, "ours", false, true], [away, true, false, "both", true, true],
    [null, false, true, "both", false, true], [null, true, false, "both", true, false],
    [null, false, false, "both", false, false],
  ] as const)("projects viewer %s with home/away shares %s/%s", (viewerSquadId, homeShares, awayShares, mode, visibleHome, visibleAway) => {
    expect(resolveSquadLineupView({ ...base, viewerSquadId, homeShares, awayShares }))
      .toEqual({ mode, visibleHome, visibleAway });
  });
  it("intersects an override with privacy without mutating the saved choice", () => {
    const saved = { ...base, awayShares: false, accountMode: "ours" as const, overrideMode: "both" as const };
    expect(resolveSquadLineupView(saved)).toEqual({ mode: "ours", visibleHome: true, visibleAway: false });
    expect(resolveSquadLineupView({ ...saved, awayShares: true }).mode).toBe("both");
    expect(saved.overrideMode).toBe("both");
    expect(resolveSquadLineupView({ ...base, accountMode: "ours", overrideMode: null }).mode).toBe("ours");
    expect(resolveSquadLineupView({ ...base, accountMode: "both", overrideMode: "ours" }).mode).toBe("ours");
  });
  it("redacts old fields by persisted side, preserves roster facts, and does not mutate canonical input", () => {
    const original = [
      { id: "h", squadId: home, team: "a" as const, lineupSlot: { position: "gk", ordinal: 1 }, checkedIn: true },
      { id: "a", squadId: away, team: "a" as const, lineupSlot: { position: "fwd", ordinal: 1 }, checkedIn: true },
      { id: "unknown", squadId: null, team: "a" as const, lineupSlot: { position: "mid", ordinal: 1 }, checkedIn: false },
    ];
    const projected = projectSquadLineupPlayers(original, { homeSquadId: home, awaySquadId: away, visibleHome: true, visibleAway: false });
    expect(projected).toEqual([original[0], { ...original[1], team: null, lineupSlot: null },
      { ...original[2], team: null, lineupSlot: null }]);
    expect(original[1]?.lineupSlot).toEqual({ position: "fwd", ordinal: 1 });
    expect(projected.map(row => row.id)).toEqual(["h", "a", "unknown"]);
    expect(projected.map(row => row.checkedIn)).toEqual([true, true, false]);
  });
  it.each([[false, true], [true, false], [false, false], [true, true]] as const)(
    "applies home/away assignment visibility independently: %s/%s", (visibleHome, visibleAway) => {
      const original = [
        { id: "h", squadId: home, team: "a" as const, lineupSlot: { position: "gk", ordinal: 1 } },
        { id: "a", squadId: away, team: "b" as const, lineupSlot: { position: "gk", ordinal: 1 } },
      ];
      const result = projectSquadLineupPlayers(original, { homeSquadId: home, awaySquadId: away, visibleHome, visibleAway });
      expect(result.map(row => [row.id, row.team, row.lineupSlot])).toEqual([
        ["h", visibleHome ? "a" : null, visibleHome ? original[0]?.lineupSlot : null],
        ["a", visibleAway ? "b" : null, visibleAway ? original[1]?.lineupSlot : null],
      ]);
    });
});

describe("per-side automatic/manual provenance", () => {
  const assignment = (playerId: string, team: "a" | "b", position: "gk" | "def" | "fwd"): LineupAssignment =>
    ({ playerId, team, slot: { position, ordinal: 1 } });
  const canonical = [assignment("h", "a", "fwd"), assignment("a", "b", "fwd")];
  const generated = [assignment("h", "a", "gk"), assignment("a", "b", "def"), assignment("new", "b", "gk")];
  const eligibleTeams = new Map<string, "a" | "b">([["h", "a"], ["a", "b"], ["new", "b"]]);
  it("preserves manual home while refreshing and admitting players on generated away", () => {
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams, homeSource: "manual", awaySource: "generated" }))
      .toEqual([generated[1], canonical[0], generated[2]]);
  });
  it("preserves manual away while refreshing generated home", () => {
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams, homeSource: "generated", awaySource: "manual" }))
      .toEqual([canonical[1], generated[0]]);
  });
  it("does not retain an out/ineligible manual player or assign them to the wrong side", () => {
    const eligible = new Map<string, "a" | "b">([["a", "b"]]);
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams: eligible, homeSource: "manual", awaySource: "manual" }))
      .toEqual([canonical[1]]);
  });
  it("leaves unstarted sides empty without changing source inputs", () => {
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams, homeSource: null, awaySource: null }))
      .toEqual([]);
    expect(canonical[0]?.slot.position).toBe("fwd");
  });
  it("refreshes the generated side while leaving the other unstarted", () => {
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams,
      homeSource: null, awaySource: "generated" })).toEqual([generated[1], generated[2]]);
    expect(mergeAutomaticSquadAssignments({ canonical, generated, eligibleTeams,
      homeSource: "generated", awaySource: null })).toEqual([generated[0]]);
  });
});
