import { describe, expect, it } from "vitest";
import { createFixtureState, createMockApi } from "./index";
import { showRate } from "../reliability";

function fixture() {
  const seed = createFixtureState();
  const match = seed.matches[0]!;
  match.hostId = seed.currentUserId;
  match.kickoffAt = new Date(seed.now.getTime() - 2 * 60 * 60_000).toISOString();
  match.durationMin = 90;
  match.status = "completed";
  return { seed, match, api: createMockApi(seed) };
}

describe("not played mock contract", () => {
  it("offers controller actions and restores the original attendance after undo", async () => {
    const { match, api } = fixture();
    const before = await api.getMatch(match.id);
    expect(before.viewer.canMarkNotPlayed).toBe(true);
    const marked = await api.setMatchNotPlayed(match.id);
    expect(marked.status).toBe("cancelled");
    expect(marked.notPlayedAt).toBeTruthy();
    expect((await api.listMatches()).find(candidate => candidate.id === match.id)?.notPlayedAt).toBe(marked.notPlayedAt);
    expect(marked.viewer.canUndoNotPlayed).toBe(true);
    expect(marked.viewer.canRate).toBe(false);
    expect(marked.players.every(player => player.attendance === "unknown" && player.checkedInAt === null)).toBe(true);
    expect((await api.setMatchNotPlayed(match.id)).notPlayedAt).toBe(marked.notPlayedAt);
    const restored = await api.setMatchNotPlayed(match.id, true);
    expect(restored.notPlayedAt).toBeNull();
    expect(restored.status).toBe("completed");
    expect(restored.players.map(player => player.attendance)).toEqual(before.players.map(player => player.attendance));
  });
  it("closes undo at exactly 72 hours", async () => {
    const { seed, match, api } = fixture();
    await api.setMatchNotPlayed(match.id);
    api.advanceTo(new Date(seed.now.getTime() + 72 * 60 * 60_000));
    expect((await api.getMatch(match.id)).viewer.canUndoNotPlayed).toBe(false);
    await expect(api.setMatchNotPlayed(match.id, true)).rejects.toMatchObject({ code: "rsvp_closed" });
  });
  it("removes the match from profile history and applied ratings, then restores it", async () => {
    const { seed, match } = fixture();
    const player = seed.players.find(candidate => candidate.id === seed.currentUserId)!;
    player.history = [{ kickoffAt: new Date(match.kickoffAt), checkedInAt: new Date(match.kickoffAt), attendance: "present" }];
    player.matchesPlayed = 1;
    seed.ratingsRevealedAt[match.id] = seed.now.toISOString();
    seed.ratings = seed.players.slice(1, 5).map(rater => ({ matchId: match.id, raterId: rater.id, rateeId: player.id, stars: 5, overall: 99 }));
    const api = createMockApi(seed);
    await api.setMatchNotPlayed(match.id);
    expect(await api.me()).toMatchObject({ matchesPlayed: 0, showRate: null, rating: 80 });
    await api.setMatchNotPlayed(match.id, true);
    expect(await api.me()).toMatchObject({ matchesPlayed: 1, showRate: showRate(player.history) });
    expect((await api.me()).rating).toBeGreaterThan(80);
  });
  it("refuses before kickoff and rejects ordinary cancellations as undo targets", async () => {
    const { seed, match } = fixture();
    match.kickoffAt = new Date(seed.now.getTime() + 60_000).toISOString();
    match.status = "filling";
    const api = createMockApi(seed);
    await expect(api.setMatchNotPlayed(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });
    await api.cancelMatch(match.id);
    await expect(api.setMatchNotPlayed(match.id, true)).rejects.toMatchObject({ code: "rsvp_closed" });
  });
  it("does not reveal a match with no check-ins or vouches", async () => {
    const { seed, match } = fixture();
    match.status = "settled";
    seed.ratingsRevealedAt[match.id] = seed.now.toISOString();
    for (const player of match.players) { player.attendance = "unknown"; player.checkedInAt = null; }
    const actual = await createMockApi(seed).getMatch(match.id);
    expect(actual.attendanceUnrecorded).toBe(true);
    expect(actual.ratingsRevealedAt).toBeNull();
    expect(actual.mvpResult?.status).not.toBe("revealed");
    expect((await createMockApi(seed).listMatches()).find(candidate => candidate.id === match.id)?.attendanceUnrecorded).toBe(true);
  });
});
