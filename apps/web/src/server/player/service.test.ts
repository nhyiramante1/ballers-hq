import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_HOST_ID } from "../demo-match/config";
import {
  assertVisiblePlayerId,
  historiesFromRows,
  isFoundingMember,
  profilePatch,
  toPlayerSummaries,
  toPlayerSummary,
  type PlayerHistoryRow,
} from "./service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const NOW = new Date("2026-08-15T22:00:00.000Z");

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Mapping evidence belongs in the fast lane; the database file retains UPDATE semantics. */
describe("profilePatch", () => {
  it("omits keys the caller did not send, rather than mapping them to undefined", () => {
    expect(Object.keys(profilePatch({ jerseyNo: 3 }))).toEqual(["jerseyNo"]);
    expect(Object.keys(profilePatch({}))).toEqual([]);
  });

  it("keeps null, because null is the instruction to clear", () => {
    expect(profilePatch({ snapHandle: null })).toEqual({ snapHandle: null });
  });

  it("stores Snapchat as the legacy null and preserves every other explicit platform", () => {
    expect(profilePatch({ socialPlatform: "snapchat" })).toEqual({ socialPlatform: null });
    expect(profilePatch({ socialPlatform: "instagram" })).toEqual({ socialPlatform: "instagram" });
  });

  it("does not alias the caller's positions array", () => {
    const positions: Array<"gk" | "fwd"> = ["gk"];
    const patch = profilePatch({ positions });
    positions.push("fwd");
    expect(patch.positions).toEqual(["gk"]);
  });

  it("serializes a consent write on the same profile row that rating submission locks", () => {
    const source = readFileSync(new URL("./service.ts", import.meta.url), "utf8");
    const start = source.indexOf("else if (input.allowCrossSquadRatings !== undefined)");
    const consentBranch = source.slice(start, source.indexOf("} else {", start));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(consentBranch).toContain("db.transaction");
    expect(consentBranch).toContain(".where(eq(profiles.userId, playerId))");
    expect(consentBranch).toContain('.for("update")');
    expect(consentBranch.indexOf(".where(eq(profiles.userId, playerId))"))
      .toBeLessThan(consentBranch.indexOf('.for("update")'));
    expect(consentBranch.indexOf('.for("update")'))
      .toBeLessThan(consentBranch.indexOf(".update(profiles)"));
  });
});

describe("founding-member cutoff", () => {
  it("qualifies only profiles created strictly before the configured instant", () => {
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "2026-09-01T00:00:00.000Z");

    expect(isFoundingMember(new Date("2026-08-31T23:59:59.999Z"))).toBe(true);
    expect(isFoundingMember(new Date("2026-09-01T00:00:00.000Z"))).toBe(false);
    expect(isFoundingMember(new Date("2026-09-01T00:00:00.001Z"))).toBe(false);
    expect(isFoundingMember(null)).toBe(false);
  });

  it("qualifies nobody while the cutoff is unset", () => {
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "");

    expect(isFoundingMember(new Date("2020-01-01T00:00:00.000Z"))).toBe(false);
  });
});

function historyRow(overrides: Partial<PlayerHistoryRow> = {}): PlayerHistoryRow {
  return {
    userId: USER_ID,
    attendance: "present",
    checkedInAt: new Date("2026-08-15T19:55:00.000Z"),
    kickoffAt: new Date("2026-08-15T20:00:00.000Z"),
    durationMin: 90,
    hostId: "20000000-0000-4000-8000-000000000001",
    ...overrides,
  };
}

describe("player history", () => {
  it("excludes demo-hosted attendance from player reliability", () => {
    const histories = historiesFromRows([
      historyRow({ attendance: "late" }),
      historyRow({ attendance: "no_show", hostId: DEMO_HOST_ID }),
    ], NOW);

    expect(histories.get(USER_ID)?.map((outcome) => outcome.attendance)).toEqual(["late"]);
  });

  it("ignores matches that have not finished and unknown attendance", () => {
    const histories = historiesFromRows([
      historyRow({ kickoffAt: new Date("2026-08-15T21:00:00.000Z") }),
      historyRow({ attendance: "unknown" }),
    ], NOW);

    expect(histories).toEqual(new Map());
  });
});

describe("player projection", () => {
  it("projects profile identity and computes live reliability from real history", () => {
    const profile = {
      userId: USER_ID,
      displayName: "Nhyira",
      nickname: null,
      snapHandle: "nhyira",
      socialPlatform: "instagram" as const,
      positions: ["mid" as const],
      jerseyNo: 8,
      matchNotificationsEnabled: true,
      matchCallsNotificationsEnabled: true,
      checkInNotificationsEnabled: true,
      squadReachNotificationsEnabled: true,
      resultsNotificationsEnabled: true,
      squadAdminNotificationsEnabled: true,
      appMode: "playing" as const,
      appModeChosenAt: null,
      lineupViewMode: "both" as const,
      lineupViewRevision: 0,
      allowCrossSquadRatings: false,
      onboardingVersion: 0,
      // Migration 0012's column. `public` is the row default, so this fixture keeps
      // representing an ordinary existing account rather than opting into a new state.
      // A duplicate of this key arrived with CV-106's rebase and was removed on merge.
      visibility: "public" as const,
      ogBadgeRevealedAt: null,
      rating: 82.6,
      matchesPlayed: 3,
      claimedShadowAt: null,
      suspendedAt: null,
      suspensionReason: null,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const histories = historiesFromRows([
      historyRow({ attendance: "present" }),
      historyRow({
        attendance: "late",
        kickoffAt: new Date("2026-08-08T20:00:00.000Z"),
        checkedInAt: new Date("2026-08-08T20:05:00.000Z"),
      }),
      historyRow({
        attendance: "no_show",
        kickoffAt: new Date("2026-08-01T20:00:00.000Z"),
        checkedInAt: null,
      }),
    ], NOW);

    const view = {
      userId: USER_ID,
      userName: "OAuth fallback",
      userImage: "https://example.com/avatar.png",
      profile,
    };
    const summary = toPlayerSummary(view, histories);
    const legacySummary = toPlayerSummary(view, histories, false);

    expect(summary).toMatchObject({
      id: USER_ID,
      displayName: "Nhyira",
      avatarUrl: "https://example.com/avatar.png",
      socialPlatform: "instagram",
      // Stored 82.6. `displayRating` floors as of 2026-08-25 — a rating holds its number until
      // the next whole one is genuinely crossed — so this reads 82 rather than the rounded 83.
      rating: 82,
      isProvisional: false,
      matchesPlayed: 3,
      badge: "usually",
    });
    expect(summary?.showRate).toBeGreaterThan(0);
    expect(summary?.punctualityMinutes).toBe(0);
    expect(summary).toMatchObject({ snapHandle: "nhyira", socialPlatform: "instagram" });
    expect(legacySummary).toMatchObject({ snapHandle: null, socialPlatform: "snapchat" });
  });

  it("keeps a player with no completed history new instead of showing zero percent", () => {
    const summary = toPlayerSummary({
      userId: USER_ID,
      userName: "New player",
      userImage: null,
      profile: null,
    }, new Map());

    expect(summary).toMatchObject({
      badge: "new", showRate: null, matchesPlayed: 0, socialPlatform: "snapchat",
    });
  });

  it("excludes the synthetic demo account from the registered squad", () => {
    const views = [
      { userId: USER_ID, userName: "Real player", userImage: null, profile: null },
      { userId: DEMO_HOST_ID, userName: "Ballers HQ Demo", userImage: null, profile: null },
    ];

    expect(toPlayerSummaries(views, new Map()).map((player) => player.id)).toEqual([USER_ID]);
  });

  it("does not expose the synthetic demo account through player detail", () => {
    expect(() => assertVisiblePlayerId(DEMO_HOST_ID)).toThrowError(
      expect.objectContaining({ code: "not_found" }),
    );
    expect(() => assertVisiblePlayerId(USER_ID)).not.toThrow();
  });
});
