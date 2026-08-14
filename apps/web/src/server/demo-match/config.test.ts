import { describe, expect, it } from "vitest";
import {
  DEMO_MATCH_HREF,
  DEMO_MATCH_ID,
  DEMO_MATCH_SLUG,
  demoMatchHrefFor,
  demoSchedule,
  demoPlayerSeeds,
  nextDemoKickoff,
} from "./config";

describe("demo match landing guard", () => {
  const now = new Date("2026-08-14T12:00:00.000Z");
  const future = new Date("2026-08-15T20:00:00.000Z");

  it("returns the landing href only for the seeded public match", () => {
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "locked", kickoffAt: future }, now))
      .toBe(DEMO_MATCH_HREF);
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "draft", kickoffAt: future }, now)).toBeNull();
    expect(demoMatchHrefFor({ slug: "old-demo", status: "locked", kickoffAt: future }, now)).toBeNull();
    expect(demoMatchHrefFor(null, now)).toBeNull();
  });

  it("never advertises a past, completed, or cancelled match as live", () => {
    const past = new Date("2026-08-13T20:00:00.000Z");
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "locked", kickoffAt: past }, now)).toBeNull();
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "completed", kickoffAt: future }, now)).toBeNull();
    expect(demoMatchHrefFor({ slug: DEMO_MATCH_SLUG, status: "cancelled", kickoffAt: future }, now)).toBeNull();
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

  it("rolls kickoff to the next Saturday at 4 PM in Detroit across DST", () => {
    expect(nextDemoKickoff(new Date("2026-08-14T12:00:00.000Z")).toISOString())
      .toBe("2026-08-15T20:00:00.000Z");
    expect(nextDemoKickoff(new Date("2026-08-15T19:59:00.000Z")).toISOString())
      .toBe("2026-08-15T20:00:00.000Z");
    expect(nextDemoKickoff(new Date("2026-08-15T20:00:00.000Z")).toISOString())
      .toBe("2026-08-22T20:00:00.000Z");
    expect(nextDemoKickoff(new Date("2027-01-08T12:00:00.000Z")).toISOString())
      .toBe("2027-01-09T21:00:00.000Z");
  });

  it("records the real seed time as the lock time before kickoff", () => {
    const seededAt = new Date("2026-08-14T12:00:00.000Z");
    const schedule = demoSchedule(seededAt);
    expect(schedule.lockedAt).toEqual(seededAt);
    expect(schedule.lockedAt.getTime()).toBeLessThan(schedule.kickoffAt.getTime());
  });
});
