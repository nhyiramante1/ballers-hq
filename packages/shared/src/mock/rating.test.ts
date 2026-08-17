import { describe, expect, it } from "vitest";

import { ApiClientError, createFixtureState, createMockApi } from "./index";

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiClientError);
  await promise.catch((error: unknown) => {
    expect((error as ApiClientError).code).toBe(code);
  });
}

function completedWithCheckedInPeers() {
  const seed = createFixtureState();
  const match = seed.matches.find((entry) => entry.hostId === seed.currentUserId)!;
  match.status = "completed";
  const rater = match.players.find((player) => player.userId === seed.currentUserId)!;
  const ratee = match.players.find(
    (player) => player.userId !== null && player.userId !== seed.currentUserId,
  )!;
  rater.checkedInAt = match.kickoffAt;
  ratee.checkedInAt = match.kickoffAt;
  return { seed, match, rater, ratee };
}

describe("ratePlayer", () => {
  it("stores one optional peer rating and maps stars to the engine scale", async () => {
    const { seed, match, ratee } = completedWithCheckedInPeers();
    const api = createMockApi(seed);

    await expect(api.ratePlayer(match.id, ratee.id, { stars: 4.3 })).resolves.toEqual({
      matchId: match.id,
      playerId: ratee.id,
      stars: 4.3,
    });
    expect(api.listRatings()).toEqual([
      {
        matchId: match.id,
        raterId: seed.currentUserId,
        rateeId: ratee.userId,
        stars: 4.3,
        overall: 90.425,
      },
    ]);
  });

  it("replaces a corrected pre-reveal tap instead of duplicating the pair", async () => {
    const { seed, match, ratee } = completedWithCheckedInPeers();
    const api = createMockApi(seed);

    await api.ratePlayer(match.id, ratee.id, { stars: 2 });
    await api.ratePlayer(match.id, ratee.id, { stars: 4 });

    expect(api.listRatings()).toHaveLength(1);
    expect(api.listRatings()[0]).toMatchObject({ stars: 4, overall: 86.75 });
  });

  it("advertises the window only to a checked-in player on a completed match", async () => {
    const { seed, match, rater } = completedWithCheckedInPeers();
    const api = createMockApi(seed);

    expect((await api.getMatch(match.id)).viewer.canRate).toBe(true);

    rater.checkedInAt = null;
    expect((await createMockApi(seed).getMatch(match.id)).viewer.canRate).toBe(false);
  });

  it("refuses a rostered player who did not check in", async () => {
    const { seed, match, rater, ratee } = completedWithCheckedInPeers();
    rater.checkedInAt = null;
    const api = createMockApi(seed);

    await expectCode(api.ratePlayer(match.id, ratee.id, { stars: 4 }), "forbidden");
  });

  it("refuses rating somebody who did not check in", async () => {
    const { seed, match, ratee } = completedWithCheckedInPeers();
    ratee.checkedInAt = null;
    const api = createMockApi(seed);

    await expectCode(api.ratePlayer(match.id, ratee.id, { stars: 4 }), "forbidden");
  });

  it("refuses self-rating", async () => {
    const { seed, match, rater } = completedWithCheckedInPeers();
    const api = createMockApi(seed);

    await expectCode(api.ratePlayer(match.id, rater.id, { stars: 5 }), "forbidden");
  });

  it.each(["filling", "settled"] as const)(
    "refuses while the match is %s",
    async (status) => {
      const { seed, match, ratee } = completedWithCheckedInPeers();
      match.status = status;
      const api = createMockApi(seed);

      await expectCode(api.ratePlayer(match.id, ratee.id, { stars: 4 }), "rsvp_closed");
    },
  );
});
