import { describe, expect, it } from "vitest";
import {
  DEMO_MATCH_HREF,
  DEMO_MATCH_ID,
  DEMO_MATCH_SLUG,
  demoMatchHrefFor,
  demoPlayerSeeds,
} from "./config";

describe("demo match landing guard", () => {
  it("returns the landing href only for the seeded public match", () => {
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "locked" })).toBe(DEMO_MATCH_HREF);
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "draft" })).toBeNull();
    expect(demoMatchHrefFor({ slug: "old-demo", status: "locked" })).toBeNull();
    expect(demoMatchHrefFor(null)).toBeNull();
  });
});

describe("demo match seed", () => {
  it("matches the landing card's honest counts and stable identity", () => {
    const players = demoPlayerSeeds("10000000-0000-4000-8000-000000000001");
    expect(players.filter((player) => player.isVerified)).toHaveLength(10);
    expect(players.filter((player) => !player.isVerified)).toHaveLength(2);
    expect(new Set(players.map((player) => player.id))).toHaveLength(players.length);
    expect(new Set(players.map((player) => player.matchId))).toEqual(new Set([DEMO_MATCH_ID]));
  });
});
