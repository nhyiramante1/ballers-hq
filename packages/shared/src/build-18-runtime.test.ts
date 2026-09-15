import { describe, expect, it } from "vitest";
import { createMockApi, createReviewFixtureState } from "./mock";
import {
  build18MatchDetailSchema, build18MatchSummarySchema,
  build18MyProfileSchema, build18PublicMatchSchema,
} from "./build-18-runtime-schema";

describe("Build 18 runtime response parsing", () => {
  it.each(["accepted", "pending", "ordinary", "off-app"] as const)("parses the %s detail and list partition", async partition => {
    const state = createReviewFixtureState(new Date("2026-09-13T12:00:00Z"));
    const match = state.matches[0]!;
    const away = state.squads.find(squad => squad.id !== match.squad.id)!;
    if (partition === "accepted" || partition === "pending") {
      match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
      match.opponentResponse = { status: partition, respondedAt: partition === "accepted" ? state.now.toISOString() : null };
      match.teamMode = "none";
      match.players = match.players.slice(0, 4).map((player, index) => ({ ...player,
        squadId: index < 2 ? match.squad.id : away.id }));
    } else if (partition === "off-app") {
      match.opponentName = "Northside FC";
    }
    const api = createMockApi(state);
    const detail = await api.getMatch(match.id);
    const oldDetail = build18MatchDetailSchema.parse(detail);
    expect(oldDetail).not.toHaveProperty("awaySquad");
    expect(oldDetail).not.toHaveProperty("result");
    expect(oldDetail.viewer).not.toHaveProperty("viewerSquadId");
    expect(oldDetail.players.every(player => !Object.hasOwn(player, "squadId"))).toBe(true);
    expect(build18MatchSummarySchema.array().safeParse(await api.listMatches()).success).toBe(true);
    expect(build18MatchDetailSchema.safeParse(await api.getMatchBySlug(match.slug)).success).toBe(true);
  });

  it("parses the old public and private profile roots while discarding new choices and consent", async () => {
    const state = createReviewFixtureState(new Date("2026-09-13T12:00:00Z"));
    const api = createMockApi(state);
    const match = state.matches[0]!;
    const oldPublic = build18PublicMatchSchema.parse(await api.getPublicMatch(match.slug));
    expect(oldPublic).not.toHaveProperty("guestSquadChoices");
    const oldProfile = build18MyProfileSchema.parse(await api.me());
    expect(oldProfile).not.toHaveProperty("allowCrossSquadRatings");
    expect(oldProfile).not.toHaveProperty("lineupViewMode");
  });
});
