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
  it("reports a double walkover with no winner and no score", async () => {
    const f = resultFixture();
    const reported = await createMockApi(f.state).reportMatchResult(f.match.id, {
      kind: "forfeit", expectedRevision: 0, forfeitedSide: "both",
    });
    expect(reported.result).toMatchObject({ revision: 1, forfeitedSide: "both", outcome: null,
      homeScore: null, awayScore: null });
  });

  it("lets the non-player organiser report and correct while both squad chairs are refused", async () => {
    const f = resultFixture();
    const organiser = f.state.players.find(player =>
      !f.home.memberIds.includes(player.id) && !f.away.memberIds.includes(player.id));
    if (!organiser) throw new Error("Missing neutral organiser fixture");
    Object.assign(f.match, { organizerId: organiser.id });
    f.match.hostId = organiser.id;
    f.match.homeSquadResponse = { status: "accepted", respondedAt: "2026-09-13T12:00:00.000Z" };
    f.state.currentUserId = organiser.id;
    expect(f.match.players.some(player => player.userId === organiser.id)).toBe(false);

    const organiserApi = createMockApi(f.state);
    const reported = await organiserApi.reportMatchResult(f.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    });
    expect(reported.viewer.canCorrectResult).toBe(true);
    await expect(organiserApi.reportMatchResult(f.match.id, {
      kind: "score", expectedRevision: 1, homeScore: 2, awayScore: 1,
    })).resolves.toMatchObject({ result: { revision: 2, outcome: "home_win" } });

    for (const chairId of [f.home.createdBy, f.away.createdBy]) {
      f.state.currentUserId = chairId;
      await expect(createMockApi(f.state).reportMatchResult(f.match.id, {
        kind: "outcome", expectedRevision: 0, outcome: "draw",
      })).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it.each(["home", "away"] as const)(
    "lets the %s chair dispute an organiser-filed result",
    async side => {
      const f = resultFixture(side);
      const organiser = f.state.players.find(player =>
        !f.home.memberIds.includes(player.id) && !f.away.memberIds.includes(player.id));
      if (!organiser) throw new Error("Missing neutral organiser fixture");
      Object.assign(f.match, { organizerId: organiser.id });
      f.match.hostId = organiser.id;
      f.match.homeSquadResponse = { status: "accepted", respondedAt: "2026-09-13T12:00:00.000Z" };
      f.state.resultReportedBy = { [f.match.id]: organiser.id };
      f.match.result = {
        status: "pending",
        reportClosesAt: new Date(f.state.now.getTime() + 72 * 60 * 60_000).toISOString(),
        revision: 1,
        outcome: "draw",
        homeScore: null,
        awayScore: null,
        reportedAt: f.state.now.toISOString(),
        challengeClosesAt: new Date(f.state.now.getTime() + 72 * 60 * 60_000).toISOString(),
        disputeWindowOpen: false,
      };

      const api = createMockApi(f.state);
      expect((await api.getMatch(f.match.id)).viewer.canDisputeResult).toBe(true);
      await expect(api.disputeMatchResult(f.match.id, { expectedRevision: 1 }))
        .resolves.toMatchObject({ result: { status: "disputed", revision: 2,
          disputedBySide: side } });
      await expect(api.withdrawMatchResultDispute(f.match.id, { expectedRevision: 2 }))
        .resolves.toMatchObject({ result: { status: "pending", revision: 3,
          disputedBySide: null } });
    },
  );

  it("withholds contested results from outsiders and publishes final facts only", async () => {
    const f = resultFixture();
    const outsider = f.state.players.find((player) =>
      !f.home.memberIds.includes(player.id) && !f.away.memberIds.includes(player.id));
    const rosterTemplate = f.match.players[0];
    if (!outsider || !rosterTemplate) throw new Error("Missing outsider fixture");
    f.match.players.push({
      ...rosterTemplate,
      id: "40000000-0000-4000-8000-000000000099",
      userId: outsider.id,
      displayName: outsider.displayName,
      squadId: f.home.id,
    });
    f.state.currentUserId = outsider.id;
    const reportClosesAt = new Date(f.match.kickoffAt).getTime() + 72 * 60 * 60 * 1_000;
    const challengeClosesAt = new Date(f.state.now.getTime() + 72 * 60 * 60 * 1_000).toISOString();
    f.match.result = {
      status: "pending",
      reportClosesAt: new Date(reportClosesAt).toISOString(),
      revision: 1,
      outcome: "home_win",
      homeScore: 3,
      awayScore: 2,
      reportedAt: f.state.now.toISOString(),
      challengeClosesAt,
      disputeWindowOpen: true,
    };
    const api = createMockApi(f.state);

    expect((await api.getMatch(f.match.id)).result).toBeNull();
    expect((await api.getPublicMatch(f.match.slug)).result).toBeNull();

    api.advanceTo(new Date(challengeClosesAt));
    expect((await api.getMatch(f.match.id)).result).toMatchObject({ status: "final" });
    expect((await api.getPublicMatch(f.match.slug)).result).toEqual({
      status: "final", outcome: "home_win", homeScore: 3, awayScore: 2,
      homeName: f.match.squad.name, awayName: f.match.awaySquad!.name,
    });
  });

  it.each(["home", "away"] as const)("withholds a contested result when the %s membership becomes archived", async side => {
    const f = resultFixture(side);
    const memberId = side === "home"
      ? f.home.memberIds.find((id) => id !== f.match.hostId && id !== f.home.createdBy &&
          !f.away.memberIds.includes(id) && !f.home.memberRoles?.[id])
      : f.awayOwner.id;
    if (!memberId) throw new Error(`Missing ${side} member`);
    f.state.currentUserId = memberId;
    f.match.result = {
      status: "pending", reportClosesAt: new Date(f.state.now.getTime() + 72 * 60 * 60_000).toISOString(),
      revision: 1, outcome: "home_win", homeScore: null, awayScore: null,
      reportedAt: f.state.now.toISOString(),
      challengeClosesAt: new Date(f.state.now.getTime() + 72 * 60 * 60_000).toISOString(),
      disputeWindowOpen: true,
    };
    expect((await createMockApi(f.state).getMatch(f.match.id)).result).toMatchObject({ status: "pending" });
    (side === "home" ? f.home : f.away).archivedAt = f.state.now.toISOString();
    expect((await createMockApi(f.state).getMatch(f.match.id)).result).toBeNull();
    (side === "home" ? f.home : f.away).archivedAt = null;
    expect((await createMockApi(f.state).getMatch(f.match.id)).result).toMatchObject({ status: "pending" });
  });

  it("never publishes a disputed mock result after its challenge deadline", async () => {
    const f = resultFixture("away");
    f.match.hostId = f.awayOwner.id;
    const api = createMockApi(f.state);
    await api.reportMatchResult(f.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "home_win",
    });
    const disputed = await api.disputeMatchResult(f.match.id, { expectedRevision: 1 });
    api.advanceTo(new Date(disputed.result!.challengeClosesAt!));

    expect((await api.getPublicMatch(f.match.slug)).result).toBeNull();
  });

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

  it("mirrors correction, dispute preservation, withdrawal, and fresh dispute for a dual controller", async () => {
    const f = resultFixture("away");
    f.match.hostId = f.awayOwner.id;
    const api = createMockApi(f.state);
    let detail = await api.reportMatchResult(f.match.id, {
      kind: "score", expectedRevision: 0, homeScore: 2, awayScore: 1,
    });
    expect(detail).toMatchObject({
      result: { status: "pending", revision: 1 },
      viewer: { canCorrectResult: true, canDisputeResult: true, canWithdrawResultDispute: false },
    });
    detail = await api.disputeMatchResult(f.match.id, { expectedRevision: 1 });
    const firstChallengeClose = detail.result?.challengeClosesAt;
    expect(detail).toMatchObject({
      result: { status: "disputed", revision: 2 },
      viewer: { canCorrectResult: true, canDisputeResult: false, canWithdrawResultDispute: true },
    });
    api.advanceTo(new Date(f.state.now.getTime() + 1_000));
    detail = await api.reportMatchResult(f.match.id, {
      kind: "outcome", expectedRevision: 2, outcome: "draw",
    });
    expect(detail).toMatchObject({ result: { status: "disputed", revision: 3, outcome: "draw" } });
    expect(detail.result?.challengeClosesAt).not.toBe(firstChallengeClose);
    const correctedChallengeClose = detail.result?.challengeClosesAt;
    detail = await api.withdrawMatchResultDispute(f.match.id, { expectedRevision: 3 });
    expect(detail).toMatchObject({ result: { status: "pending", revision: 4 } });
    expect(detail.result?.challengeClosesAt).toBe(correctedChallengeClose);
    detail = await api.disputeMatchResult(f.match.id, { expectedRevision: 4 });
    expect(detail).toMatchObject({ result: { status: "disputed", revision: 5, disputeWindowOpen: true } });
    api.advanceTo(new Date(correctedChallengeClose!));
    expect(await api.getMatch(f.match.id)).toMatchObject({
      result: { status: "disputed", revision: 5, disputeWindowOpen: false },
      viewer: { canWithdrawResultDispute: false },
    });
  });

  it("makes repeated, stale, wrong-side, and deadline dispute failures explicit", async () => {
    const home = resultFixture();
    const homeApi = createMockApi(home.state);
    await homeApi.reportMatchResult(home.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "home_win",
    });
    await expect(homeApi.disputeMatchResult(home.match.id, { expectedRevision: 1 }))
      .rejects.toMatchObject({ code: "forbidden" });

    const dual = resultFixture("away");
    dual.match.hostId = dual.awayOwner.id;
    const api = createMockApi(dual.state);
    const reported = await api.reportMatchResult(dual.match.id, {
      kind: "outcome", expectedRevision: 0, outcome: "draw",
    });
    if (!reported.result?.challengeClosesAt) throw new Error("Missing challenge deadline");
    await api.disputeMatchResult(dual.match.id, { expectedRevision: 1 });
    await expect(api.disputeMatchResult(dual.match.id, { expectedRevision: 2 }))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(api.withdrawMatchResultDispute(dual.match.id, { expectedRevision: 1 }))
      .rejects.toMatchObject({ code: "lineup_conflict" });
    api.advanceTo(new Date(reported.result.challengeClosesAt));
    await expect(api.withdrawMatchResultDispute(dual.match.id, { expectedRevision: 2 }))
      .rejects.toMatchObject({ code: "validation_failed" });
  });
});
