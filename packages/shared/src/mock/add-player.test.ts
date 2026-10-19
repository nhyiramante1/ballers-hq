import { describe, expect, it } from "vitest";

import { confirmedCount } from "../match-rules";
import { ApiClientError, createFixtureState, createMockApi } from "./index";

/**
 * CB-30 — a host adding somebody who is not on the app.
 *
 * The behaviour under test is not "a row appears". It is that the row **counts**, which is
 * the entire reason the route was approved: the only other path for an app-less player is
 * the public poster, whose snap handle is mandatory, and a guest does not count toward the
 * threshold until approved. So a person certainly coming could not be counted, and the
 * threshold is the product.
 */
async function hostedMatch() {
  const seed = createFixtureState();
  const api = createMockApi(seed);
  const matches = await api.listMatches();
  const hosted = matches.find((match) => match.viewer.isHost);
  if (!hosted) throw new Error("fixture has no hosted match");
  return { api, seed, matchId: hosted.id };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiClientError);
  await promise.catch((error: unknown) => {
    expect((error as ApiClientError).code).toBe(code);
  });
}

describe("addPlayer", () => {
  it("adds the player and counts them immediately", async () => {
    const { api, matchId } = await hostedMatch();
    const before = (await api.getMatch(matchId)).counts.confirmed;

    const match = await api.addPlayer(matchId, { name: "Kwame Boateng" });

    // The assertion that matters. A row that appears but does not move `confirmed` would
    // leave the threshold exactly as broken as before the route existed.
    expect(match.counts.confirmed).toBe(before + 1);
    const added = match.players.find((player) => player.displayName === "Kwame Boateng");
    expect(added).toMatchObject({
      source: "host_added",
      isVerified: true,
      rsvp: "in",
      userId: null,
    });
  });

  it("adds a number-only player without moderation and preserves football details", async () => {
    const { api, matchId } = await hostedMatch();
    const before = (await api.getMatch(matchId)).counts.confirmed;

    const match = await api.addPlayer(matchId, { jerseyNo: 27, preferredPosition: "fwd" });

    expect(match.counts.confirmed).toBe(before + 1);
    expect(match.players.find((player) => player.displayName === "#27")).toMatchObject({
      source: "host_added",
      isVerified: true,
      rsvp: "in",
      userId: null,
      jerseyNo: 27,
      preferredPositions: ["fwd"],
    });
  });

  it("rejects an add with neither a name nor a jersey number", async () => {
    const { api, matchId } = await hostedMatch();

    await expectCode(api.addPlayer(matchId, {} as never), "validation_failed");
  });

  /**
   * `isVerified: true` is sub-decision 1 and the difference from a `web_guest`. Pinned
   * separately from the count so that if somebody later inserts these unverified "to be
   * safe", the failure names the reason rather than showing up as an off-by-one.
   */
  it("does not leave the added player awaiting approval", async () => {
    const { api, matchId } = await hostedMatch();
    const before = (await api.getMatch(matchId)).counts.guestsPending;

    const match = await api.addPlayer(matchId, { name: "Kwame Boateng" });

    // Unchanged rather than zero: a fixture match already carries a pending `web_guest`, and
    // asserting zero here would pass only by accident on a fixture without one.
    expect(match.counts.guestsPending).toBe(before);
  });

  it("refuses an ordinary member who is not a match controller", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId);
    // Every fixture match is hosted by the viewer, so a non-host case has to be built rather
    // than found — the first version of this test looked for one and silently had nothing to
    // assert against.
    hosted!.hostId = "10000000-0000-4000-8000-000000000002";
    const squad = seed.squads.find(squad => squad.id === hosted!.squad.id)!;
    squad.createdBy = hosted!.hostId;
    squad.memberRoles = { ...squad.memberRoles, [seed.currentUserId]: "member" };
    const api = createMockApi(seed);

    await expectCode(api.addPlayer(hosted!.id, { name: "Kwame Boateng" }), "forbidden");
  });

  it("refuses a cancelled match with the code that says so", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId);
    hosted!.status = "cancelled";
    const api = createMockApi(seed);

    await expectCode(api.addPlayer(hosted!.id, { name: "Kwame Boateng" }), "match_cancelled");
  });

  it.each(["settled", "draft"] as const)(
    "refuses a %s match, matching the shared status rule",
    async (status) => {
      const seed = createFixtureState();
      const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId);
      hosted!.status = status;
      const api = createMockApi(seed);

      await expectCode(api.addPlayer(hosted!.id, { name: "Kwame Boateng" }), "rsvp_closed");
    },
  );

  /**
   * `live` is open, like every other action on a match that has kicked off but not ended.
   * A host standing on the pitch as somebody turns up is precisely when this gets used.
   */
  it("still allows adding once the match is live", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId);
    hosted!.status = "live";
    const api = createMockApi(seed);

    const match = await api.addPlayer(hosted!.id, { name: "Kwame Boateng" });

    expect(match.players.some((player) => player.displayName === "Kwame Boateng")).toBe(true);
  });

  it("keeps an overflow addition confirmed for the bench when the pitch is full", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId);
    // Arrangement, not assertion: this stages a full match, and what is asserted below is
    // the bench behaviour. So importing the rule is not circular — the alternative is
    // a copy of it inside the row that says it exists once.
    const confirmed = confirmedCount(hosted!.players);
    hosted!.opponentName = "Northside FC";
    hosted!.maxPlayers = confirmed;
    const api = createMockApi(seed);

    const match = await api.addPlayer(hosted!.id, { name: "Kwame Boateng" });

    const added = match.players.find((player) => player.displayName === "Kwame Boateng");
    expect(added?.rsvp).toBe("in");
    expect(match.counts.confirmed).toBe(confirmed + 1);
  });

  it("keeps two additions separate rather than overwriting one row", async () => {
    const { api, matchId } = await hostedMatch();

    await api.addPlayer(matchId, { name: "Kwame Boateng" });
    const match = await api.addPlayer(matchId, { name: "Ama Serwaa" });

    const added = match.players.filter((player) => player.source === "host_added");
    expect(added.map((player) => player.displayName)).toEqual(["Kwame Boateng", "Ama Serwaa"]);
    expect(new Set(added.map((player) => player.id)).size).toBe(2);
  });
});
