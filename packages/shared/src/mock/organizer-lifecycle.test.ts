import { describe, expect, it } from "vitest";

import { createMockApi } from "./index";
import { createReviewFixtureState } from "./fixtures";

describe("mock organiser lifecycle", () => {
  it.each([
    ["home", "archivedAt"],
    ["away", "archivedAt"],
    ["home", "suspendedAt"],
    ["away", "suspendedAt"],
  ] as const)("cancels deletion handover when the %s squad is %s", async (side, field) => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const match = state.matches.find((candidate) => candidate.organizerId != null);
    const home = match && state.squads.find((squad) => squad.id === match.squad.id);
    const away = match?.awaySquad && state.squads.find((squad) => squad.id === match.awaySquad?.id);
    if (!match?.organizerId || !home || !away) throw new Error("Missing organiser fixture");
    state.currentUserId = match.organizerId;
    match.status = "filling";
    match.homeSquadResponse = { status: "accepted", respondedAt: "2028-01-08T10:00:00.000Z" };
    match.opponentResponse = { status: "accepted", respondedAt: "2028-01-08T11:00:00.000Z" };
    const unavailable = side === "home" ? home : away;
    unavailable[field] = state.now.toISOString();

    const outcome = await createMockApi(state).deleteAccount();

    expect(outcome.cancelled).toMatchObject([{ matchId: match.id }]);
    expect(outcome.transferred).toEqual([]);
  });
});
