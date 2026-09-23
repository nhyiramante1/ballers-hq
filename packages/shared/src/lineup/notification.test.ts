import { describe, expect, it } from "vitest";

import { lineupChangeNotificationUserIds, type LineupNotificationRosterEntry } from ".";

const roster: LineupNotificationRosterEntry[] = [
  { playerId: "actor-player", userId: "actor", team: "a", slot: { position: "gk", ordinal: 1 } },
  { playerId: "moved-player", userId: "moved", team: "a", slot: { position: "def", ordinal: 1 } },
  { playerId: "same-player", userId: "same", team: "a", slot: { position: "fwd", ordinal: 1 } },
  { playerId: "bench-player", userId: "bench", team: null, slot: null },
  { playerId: "guest", userId: null, team: null, slot: null },
];

const assignments = [
  { playerId: "actor-player", team: "a" as const, slot: { position: "gk" as const, ordinal: 1 } },
  { playerId: "moved-player", team: "a" as const, slot: { position: "mid" as const, ordinal: 1 } },
  { playerId: "same-player", team: "a" as const, slot: { position: "fwd" as const, ordinal: 1 } },
];

describe("lineup change notification recipients", () => {
  it("notifies the whole supplied side, including the bench, but never the actor", () => {
    expect(lineupChangeNotificationUserIds(roster, assignments, "actor", true))
      .toEqual(["moved", "same", "bench"]);
  });

  it("can preserve the pre-match changed-player audience", () => {
    expect(lineupChangeNotificationUserIds(roster, assignments, "actor", false))
      .toEqual(["moved"]);
  });

  it("returns no recipients when the lineup is unchanged", () => {
    expect(lineupChangeNotificationUserIds(roster, [
      assignments[0]!,
      { ...assignments[1]!, slot: { position: "def", ordinal: 1 } },
      assignments[2]!,
    ], "actor", true)).toEqual([]);
  });
});
