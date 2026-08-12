import { describe, expect, it } from "vitest";

import { matchDetailSchema, playerSummarySchema, publicMatchSchema } from "../contract";
import { ApiClientError, createFixtureState, createMockApi } from "./index";

async function expectCode(promise: Promise<unknown>, code: ApiClientError["code"]): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

describe("mock match API", () => {
  it("keeps every fixture within the frozen API contract", async () => {
    const api = createMockApi();
    const summaries = await api.listMatches();
    const players = await api.listPlayers();

    for (const player of players) {
      expect(playerSummarySchema.safeParse(player).success).toBe(true);
    }
    for (const match of summaries) {
      expect(matchDetailSchema.safeParse(await api.getMatch(match.id)).success).toBe(true);
      expect(publicMatchSchema.safeParse(await api.getPublicMatch(match.slug)).success).toBe(true);
    }
  });

  it("excludes unverified guests from confirmed while listing them as pending", async () => {
    const api = createMockApi();
    const match = await api.getPublicMatch("friday-fill");

    expect(match.counts.confirmed).toBe(6);
    expect(match.counts.guestsPending).toBe(1);
  });

  it("counts a conditional RSVP toward the threshold", async () => {
    const api = createMockApi();
    const matchSummary = (await api.listMatches()).find((match) => match.slug === "one-more");
    if (!matchSummary) throw new Error("Missing one-short fixture");
    const match = await api.getMatch(matchSummary.id);

    expect(match.players.some((player) => player.rsvp === "conditional")).toBe(true);
    expect(match.counts.confirmed).toBe(9);
  });

  it("throws match_cancelled when RSVPing to a cancelled match", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.status = "cancelled";

    await expectCode(createMockApi(state).setRsvp(match.id, { rsvp: "in" }), "match_cancelled");
  });

  it("throws match_full when joining a full match", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    match.maxPlayers = match.players.filter((player) => player.isVerified).length;
    state.currentUserId = state.players[13]?.id ?? "";

    await expectCode(createMockApi(state).setRsvp(match.id, { rsvp: "in" }), "match_full");
  });

  it("throws role_already_claimed for a taken role", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    await expectCode(api.claimRole(match.id, { kind: "cones" }), "role_already_claimed");
  });

  it("throws outside_checkin_window before check-in opens", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    await expectCode(
      api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 5 }),
      "outside_checkin_window",
    );
  });

  it("throws already_checked_in on a second check-in", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");
    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));
    const input = { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 5 };

    await api.checkIn(match.id, input);
    await expectCode(api.checkIn(match.id, input), "already_checked_in");
  });

  it("keeps state within an instance", async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error("Missing fixture match");
    state.currentUserId = state.players[13]?.id ?? "";
    const api = createMockApi(state);

    await api.setRsvp(match.id, { rsvp: "conditional" });
    expect((await api.getMatch(match.id)).viewer.rsvp).toBe("conditional");
  });

  it("uses advanceTo to expose the check-in window through viewer state", async () => {
    const api = createMockApi();
    const match = (await api.listMatches())[0];
    if (!match) throw new Error("Missing fixture match");

    expect((await api.getMatch(match.id)).viewer.canCheckIn).toBe(false);

    api.advanceTo(new Date(new Date(match.kickoffAt).getTime() - 10 * 60_000));
    expect((await api.getMatch(match.id)).viewer.canCheckIn).toBe(true);
  });

  it("does not share state between mock instances", async () => {
    const firstState = createFixtureState();
    const match = firstState.matches[0];
    if (!match) throw new Error("Missing fixture match");
    firstState.currentUserId = firstState.players[13]?.id ?? "";
    const first = createMockApi(firstState);
    const second = createMockApi(firstState);

    await first.setRsvp(match.id, { rsvp: "in" });

    expect((await first.getMatch(match.id)).counts.confirmed).toBe(7);
    expect((await second.getMatch(match.id)).counts.confirmed).toBe(6);
  });
});
