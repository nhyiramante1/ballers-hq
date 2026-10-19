import { describe, expect, it } from "vitest";
import { parseVouchRepairArgs } from "../../../scripts/repair-vouch-arrivals";

const matchId = "10000000-0000-4000-8000-000000000001";
const playerIds = [2, 3, 4, 5].map(value => `10000000-0000-4000-8000-00000000000${value}`);
const args = ["--match-id", matchId, "--players", playerIds.join(",")];

describe("one-match vouch repair arguments", () => {
  it("defaults to a read-only dry run for four explicit rows", () => {
    expect(parseVouchRepairArgs(args)).toMatchObject({ apply: false, matchId, playerIds });
    expect(parseVouchRepairArgs(["--match-id", matchId])).toMatchObject({ apply: false, matchId, playerIds: undefined });
  });
  it("refuses apply without a reviewed fingerprint or a repeated player ID", () => {
    expect(() => parseVouchRepairArgs([...args, "--apply"])).toThrow("fingerprint");
    expect(() => parseVouchRepairArgs(["--match-id", matchId, "--players", [...playerIds.slice(0, 3), playerIds[0]].join(",")])).toThrow("distinct");
    expect(() => parseVouchRepairArgs([...args, "--expect", "a".repeat(64)])).toThrow("fingerprint");
  });
});
