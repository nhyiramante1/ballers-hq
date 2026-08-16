import { describe, expect, it } from "vitest";

import { ApiClientError, createFixtureState, createMockApi } from "./index";

/**
 * CB-33 — the exit from `addPlayer`.
 *
 * Without it a mis-tap is permanent: a `host_added` row cannot be removed and cannot be set
 * to `out`, because `setRsvp` addresses players by `userId` and theirs is null. A phantom
 * then counts toward the threshold, and if it crosses `minPlayers` the match locks and the
 * squad is told the game is on for somebody who does not exist.
 */
async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiClientError);
  await promise.catch((error: unknown) => {
    expect((error as ApiClientError).code).toBe(code);
  });
}

async function hostedWithAdded() {
  const seed = createFixtureState();
  const api = createMockApi(seed);
  const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId)!;
  const match = await api.addPlayer(hosted.id, { name: "Kwame Boateng" });
  const added = match.players.find((player) => player.displayName === "Kwame Boateng")!;
  return { api, seed, matchId: hosted.id, addedId: added.id };
}

describe("removePlayer", () => {
  it("removes the row and gives the count back", async () => {
    const { api, matchId, addedId } = await hostedWithAdded();
    const before = (await api.getMatch(matchId)).counts.confirmed;

    const match = await api.removePlayer(matchId, addedId);

    // The whole point: the phantom stops counting toward the threshold.
    expect(match.counts.confirmed).toBe(before - 1);
    expect(match.players.some((player) => player.id === addedId)).toBe(false);
  });

  /**
   * The scoping the brief flagged, and the reason this route is narrow rather than a general
   * roster delete. A handler that removes any row would let a host silently drop a member
   * who had answered, with nothing telling them.
   */
  it("refuses to remove a player who is not host-added", async () => {
    const { api, matchId } = await hostedWithAdded();
    const match = await api.getMatch(matchId);
    const member = match.players.find((player) => player.source === "app");

    await expectCode(api.removePlayer(matchId, member!.id), "forbidden");
  });

  it("refuses to remove a pending web guest through this path", async () => {
    const { api, matchId } = await hostedWithAdded();
    const match = await api.getMatch(matchId);
    const guest = match.players.find((player) => player.source === "web_guest");

    // A guest is a different operation with a different meaning — the host declining
    // somebody who asked, rather than undoing their own entry.
    await expectCode(api.removePlayer(matchId, guest!.id), "forbidden");
  });

  it("refuses anyone who is not the host", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId)!;
    const api = createMockApi(seed);
    const withAdded = await api.addPlayer(hosted.id, { name: "Kwame Boateng" });
    const addedId = withAdded.players.find((p) => p.displayName === "Kwame Boateng")!.id;
    // Every fixture match is viewer-hosted, so the non-host case is built rather than found.
    const seedTwo = createFixtureState();
    const hostedTwo = seedTwo.matches.find((match) => match.hostId === seedTwo.currentUserId)!;
    hostedTwo.players = withAdded.players;
    hostedTwo.hostId = "10000000-0000-4000-8000-000000000002";
    const apiTwo = createMockApi(seedTwo);

    await expectCode(apiTwo.removePlayer(hostedTwo.id, addedId), "forbidden");
  });

  it("says not_found for a player who is not on this match", async () => {
    const { api, matchId } = await hostedWithAdded();

    await expectCode(
      api.removePlayer(matchId, "50000000-0000-4000-8000-000000000999"),
      "not_found",
    );
  });

  it("refuses once the match is over, so history cannot be edited", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId)!;
    const api = createMockApi(seed);
    const withAdded = await api.addPlayer(hosted.id, { name: "Kwame Boateng" });
    const addedId = withAdded.players.find((p) => p.displayName === "Kwame Boateng")!.id;

    const seedTwo = createFixtureState();
    const hostedTwo = seedTwo.matches.find((match) => match.hostId === seedTwo.currentUserId)!;
    hostedTwo.players = withAdded.players;
    hostedTwo.status = "completed";
    const apiTwo = createMockApi(seedTwo);

    await expectCode(apiTwo.removePlayer(hostedTwo.id, addedId), "rsvp_closed");
  });

  it("removes only the row asked for when two were added", async () => {
    const { api, matchId } = await hostedWithAdded();
    const second = await api.addPlayer(matchId, { name: "Ama Serwaa" });
    const secondId = second.players.find((p) => p.displayName === "Ama Serwaa")!.id;

    const match = await api.removePlayer(matchId, secondId);

    const names = match.players.filter((p) => p.source === "host_added").map((p) => p.displayName);
    expect(names).toEqual(["Kwame Boateng"]);
  });
});
