import { describe, expect, it } from "vitest";
import { matchDetailSchema, matchSummarySchema } from "../contract";
import { createMockApi, createReviewFixtureState } from "./index";

function resultFixture(viewer: "home" | "away" = "home") {
  const now = new Date("2026-09-14T14:00:00.000Z");
  const state = createReviewFixtureState(now);
  const match = state.matches[0];
  const [home, away] = state.squads;
  const awayOwner = state.players.find((player) => player.id === away?.createdBy);
  if (!match || !home || !away || !awayOwner) throw new Error("Incomplete result fixture");
  match.squad = { id: home.id, name: home.name, timezone: home.timezone, crest: home.crest };
  match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
  match.opponentResponse = { status: "accepted", respondedAt: "2026-09-13T12:00:00.000Z" };
  match.kickoffAt = "2026-09-14T10:00:00.000Z";
  match.durationMin = 90;
  match.status = "completed";
  match.result = null;
  if (viewer === "away") {
    home.memberIds = home.memberIds.filter((id) => id !== awayOwner.id);
    if (!away.memberIds.includes(awayOwner.id)) away.memberIds.push(awayOwner.id);
    away.memberRoles = { ...away.memberRoles, [awayOwner.id]: "owner" };
    state.currentUserId = awayOwner.id;
  }
  return { state, match, home, away, awayOwner };
}

describe("CV-187 mock result reporting", () => {
  it("reports an exact score, derives home orientation, and carries it through detail and summary", async () => {
    const f = resultFixture();
    const api = createMockApi(f.state);
    expect(await api.getMatch(f.match.id)).toMatchObject({ result: { status: "unreported", revision: 0 },
      viewer: { canReportResult: true } });
    const reported = await api.reportMatchResult(f.match.id, {
      kind: "score", expectedRevision: 0, homeScore: 2, awayScore: 3,
    });
    expect(reported.result).toMatchObject({ status: "pending", revision: 1, outcome: "away_win",
      homeScore: 2, awayScore: 3, reportedAt: f.state.now.toISOString() });
    expect(reported.viewer.canReportResult).toBe(false);
    expect(matchDetailSchema.safeParse(reported).success).toBe(true);
    const summary = (await api.listMatches()).find((candidate) => candidate.id === f.match.id);
    expect(matchSummarySchema.parse(summary).result).toEqual(reported.result);
  });

  it("stores outcome-only without scores and finalizes exactly at 72 hours", async () => {
    const f = resultFixture();
    const api = createMockApi(f.state);
    const reported = await api.reportMatchResult(f.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    });
    expect(reported.result).toMatchObject({ outcome: "draw", homeScore: null, awayScore: null });
    const closesAt = new Date(reported.result!.challengeClosesAt!);
    api.advanceTo(new Date(closesAt.getTime() - 1));
    expect((await api.getMatch(f.match.id)).result?.status).toBe("pending");
    api.advanceTo(closesAt);
    expect((await api.getMatch(f.match.id)).result?.status).toBe("final");
  });

  it("refuses away authority, stale writes, malformed scores, and the half-open report deadline", async () => {
    const away = resultFixture("away");
    await expect(createMockApi(away.state).reportMatchResult(away.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    })).rejects.toMatchObject({ code: "forbidden" });

    const home = resultFixture();
    const api = createMockApi(home.state);
    await expect(api.reportMatchResult(home.match.id, {
      kind: "score", expectedRevision: 0, homeScore: -1, awayScore: 0,
    })).rejects.toMatchObject({ code: "validation_failed" });
    await api.reportMatchResult(home.match.id, { kind: "outcome", expectedRevision: 0, outcome: "home_win" });
    await expect(api.reportMatchResult(home.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "away_win",
    })).rejects.toMatchObject({ code: "lineup_conflict" });

    const late = resultFixture();
    const lateApi = createMockApi(late.state);
    lateApi.advanceTo(new Date("2026-09-17T11:30:00.000Z"));
    expect((await lateApi.getMatch(late.match.id)).result?.status).toBe("closed_unreported");
    expect((await lateApi.getMatch(late.match.id)).viewer.canReportResult).toBe(false);
    await expect(lateApi.reportMatchResult(late.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    })).rejects.toMatchObject({ code: "validation_failed" });
  });

  it.each(["home", "away"] as const)("refuses an archived %s squad", async (side) => {
    const f = resultFixture();
    (side === "home" ? f.home : f.away).archivedAt = f.state.now.toISOString();
    const api = createMockApi(f.state);
    expect((await api.getMatch(f.match.id)).viewer.canReportResult).toBe(false);
    await expect(api.reportMatchResult(f.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    })).rejects.toMatchObject({ code: "not_found" });
  });
});
