import { describe, expect, it } from "vitest";

import { ratingStarsToEngineScore } from "../rating";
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

  it.each(["viewer_blocks_ratee", "ratee_blocks_viewer"] as const)(
    "refuses either direction of a block: %s",
    async (direction) => {
      const { seed, match, ratee } = completedWithCheckedInPeers();
      const block = {
        blockedUserId: ratee.userId!,
        displayName: ratee.displayName,
        createdAt: "2026-09-11T12:00:00.000Z",
      };
      const api = createMockApi(seed, direction === "viewer_blocks_ratee"
        ? { userBlocks: [block] }
        : { blockedByUserIds: [ratee.userId!] });

      await expectCode(api.ratePlayer(match.id, ratee.id, { stars: 4 }), "forbidden");
      expect(api.listRatings()).toEqual([]);
    },
  );

  it.each(["filling", "settled"] as const)(
    "refuses while the match is %s",
    async (status) => {
      const { seed, match, ratee } = completedWithCheckedInPeers();
      match.status = status;
      const api = createMockApi(seed);

      await expectCode(api.ratePlayer(match.id, ratee.id, { stars: 4 }), "rsvp_closed");
    },
  );

  it("checks the closed window before looking up a missing target", async () => {
    const { seed, match } = completedWithCheckedInPeers();
    match.status = "filling";
    const api = createMockApi(seed);

    await expectCode(api.ratePlayer(match.id, "missing-player", { stars: 4 }), "rsvp_closed");
  });
});

describe("received rating reveal", () => {
  /**
   * **CV-154: `revealed` is its own argument now, because it is its own fact.**
   *
   * This used to spell reveal as `status: "settled"`, mirroring a mock that asked the same
   * question. The server asks `matches.ratingsRevealedAt !== null`, which is independent of
   * status — and the revealed cases below now use a **completed** match, because that is the
   * shape a real person reaches: Recent lists completed matches, and no home list shows a
   * settled one.
   */
  function world(status: "completed" | "settled", count: number, revealed = false) {
    const seed = createFixtureState();
    const match = seed.matches.find((entry) => entry.hostId === seed.currentUserId);
    if (!match) throw new Error("Fixture needs a hosted match");
    match.status = status;
    const ratee = match.players.find((player) => player.userId === seed.currentUserId);
    const raters = match.players.filter(
      (player) => player.userId !== null && player.userId !== seed.currentUserId,
    ).slice(0, count);
    if (!ratee || raters.length !== count) throw new Error("Fixture needs enough registered players");
    ratee.checkedInAt = match.kickoffAt;
    const stars = [5, 4.3, 4];
    seed.ratings = raters.map((rater, index) => {
      const value = stars[index];
      if (!rater.userId || value === undefined) throw new Error("Invalid rating fixture");
      return {
        matchId: match.id,
        raterId: rater.userId,
        rateeId: seed.currentUserId,
        stars: value,
        overall: ratingStarsToEngineScore(value),
      };
    });
    if (revealed) seed.ratingsRevealedAt[match.id] = match.kickoffAt;
    return { seed, match, raters };
  }

  it("keeps every received value and identity hidden before reveal", async () => {
    const { seed, match } = world("completed", 3);
    expect((await createMockApi(seed).getMatch(match.id)).ratingReceived)
      .toEqual({ status: "pending" });
  });

  it("returns only the insufficient state below three raters", async () => {
    const { seed, match } = world("completed", 2, true);
    expect((await createMockApi(seed).getMatch(match.id)).ratingReceived)
      .toEqual({ status: "not_enough" });
  });

  it("returns the average and names without pairing a name to a score", async () => {
    const { seed, match, raters } = world("completed", 3, true);
    const expectedNames = raters.map((rater) => {
      const profile = seed.players.find((player) => player.id === rater.userId);
      return profile?.displayName ?? "Player";
    }).sort((left, right) => left.localeCompare(right));
    expect((await createMockApi(seed).getMatch(match.id)).ratingReceived).toEqual({
      status: "revealed",
      averageStars: 4.4,
      raterNames: expectedNames,
    });
  });

  it("keeps received-rating identities off match-list summaries", async () => {
    const { seed, match } = world("completed", 3, true);
    const summary = (await createMockApi(seed).listMatches())
      .find((candidate) => candidate.id === match.id);
    expect(summary).not.toHaveProperty("ratingReceived");
  });
});
