import { describe, expect, it } from "vitest";
import { publicMatchResultSchema, publicMatchSchema } from "./contract";
import { createFixtureState, createMockApi } from "./mock";

describe("finished public match compatibility", () => {
  it("includes a public deadline only before reveal and expiry", async () => {
    const state = createFixtureState();
    const match = state.matches.find(match => match.slug === "match-on")!;
    match.kickoffAt = new Date(state.now.getTime() - 60 * 60_000).toISOString();
    match.endedAt = new Date(state.now.getTime() - 30 * 60_000).toISOString();
    match.status = "completed";
    delete state.ratingsRevealedAt[match.id];
    const api = createMockApi(state);
    const payload = await api.getPublicMatch(match.slug);
    expect(payload.ratingsOpenUntil).toBe(new Date(new Date(match.kickoffAt).getTime() +
      (match.durationMin + 24 * 60) * 60_000).toISOString());
    const { ratingsOpenUntil: _deadline, ...legacy } = payload;
    expect(publicMatchSchema.parse(legacy).ratingsOpenUntil).toBeUndefined();
    state.ratingsRevealedAt[match.id] = state.now.toISOString();
    expect((await createMockApi(state).getPublicMatch(match.slug)).ratingsOpenUntil).toBeNull();
    delete state.ratingsRevealedAt[match.id];
    state.now = new Date(payload.ratingsOpenUntil!);
    expect((await createMockApi(state).getPublicMatch(match.slug)).ratingsOpenUntil).toBeNull();
  });

  it("keeps the mock's finished public roster limited to attendance evidence", async () => {
    const state = createFixtureState();
    const match = state.matches.find(match => match.slug === "match-on")!;
    match.status = "completed";
    match.kickoffAt = new Date(state.now.getTime() - 60 * 60_000).toISOString();
    match.endedAt = new Date(state.now.getTime() - 30 * 60_000).toISOString();
    match.durationMin = 90;
    match.players = match.players.slice(0, 4).map((player, index) => ({
      ...player,
      attendance: index === 0 ? "present" : index === 1 ? "no_show" : "unknown",
      checkedInAt: index === 2 ? new Date(state.now.getTime() - 11 * 60_000).toISOString() : null,
    }));
    const payload = await createMockApi(state).getPublicMatch(match.slug);
    expect(payload.status).toBe("completed");
    expect(payload.rosterKind).toBe("played");
    expect(payload.players).toHaveLength(2);
    expect(payload.counts).toMatchObject({ confirmed: 2, guestsPending: 0, expectedTurnout: null });
  });

  it("defaults a payload from an older server to the confirmed roster", async () => {
    const { rosterKind: _kind, ...legacy } = await createMockApi().getPublicMatch("match-on");
    expect(publicMatchSchema.parse(legacy).rosterKind).toBe("confirmed");
    expect(publicMatchSchema.parse({ ...legacy, rosterKind: undefined }).rosterKind).toBe("confirmed");
  });

  it("accepts old final results and gives absent names a null fallback", () => {
    expect(publicMatchResultSchema.parse({
      status: "final", outcome: "home_win", homeScore: 3, awayScore: 1,
    })).toMatchObject({ homeName: null, awayName: null });
  });
});
