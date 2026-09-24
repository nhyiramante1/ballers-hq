import { describe, expect, it } from "vitest";

import { createReviewFixtureState } from "./fixtures";
import { ApiClientError, createMockApi } from "./index";

function organizerWorld() {
  const seed = createReviewFixtureState(new Date("2026-09-23T16:00:00.000Z"));
  const match = seed.matches.find((entry) => entry.awaySquad !== null &&
    entry.status !== "completed" &&
    seed.squads.some((squad) => squad.id === entry.awaySquad?.id))!;
  match.organizerId = seed.currentUserId;
  match.hostId = seed.currentUserId;
  match.status = "filling";
  match.homeSquadResponse = {
    status: "accepted",
    respondedAt: "2026-09-22T12:00:00.000Z",
  };
  match.opponentResponse = {
    status: "accepted",
    respondedAt: "2026-09-22T11:00:00.000Z",
  };
  return { seed, match };
}

describe("neutral organiser invariants", () => {
  it("does not gain side authority from later owner or manager membership", async () => {
    const { seed, match } = organizerWorld();
    match.homeSquadResponse = { status: "pending", respondedAt: null };
    const api = createMockApi(seed);

    expect((await api.getMatch(match.id)).viewer).toMatchObject({
      isOrganizer: true,
      canRespondForHomeSquad: false,
      canRespondForAwaySquad: false,
      canEditLineup: false,
    });
    await expect(api.acceptSquadMatch(match.id, {
      actingSquadId: match.squad.id,
      minPlayers: 4,
    })).rejects.toBeInstanceOf(ApiClientError);
  });

  it("returns deletion to the first accepting squad, not a confirmed player", async () => {
    const { seed, match } = organizerWorld();
    const away = seed.squads.find((squad) => squad.id === match.awaySquad?.id)!;
    const expectedController = away.memberIds.find((userId) => {
      const role = away.memberRoles?.[userId] ?? (away.createdBy === userId ? "owner" : "member");
      return userId !== seed.currentUserId && (role === "owner" || role === "manager");
    })!;
    const api = createMockApi(seed);

    await api.deleteAccount();
    const updated = await api.getMatch(match.id);

    expect(updated.organizerId).toBeNull();
    expect(updated.squad.id).toBe(away.id);
    expect(updated.hostId).toBe(expectedController);
  });
});
