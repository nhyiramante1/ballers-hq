import { describe, expect, it } from "vitest";

import { ApiClientError, createFixtureState, createMockApi } from "./index";

/**
 * CV-35 — the correction path for an automatic no-show.
 *
 * `adjudicateNoShows` marks people absent without anyone deciding to, so this is the only
 * route back. Until it had a client method the product could damage somebody's show rate and
 * offer them no way to contest it.
 */
async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiClientError);
  await promise.catch((error: unknown) => {
    expect((error as ApiClientError).code).toBe(code);
  });
}

/** A completed match where the viewer hosts and somebody was marked a no-show. */
function completedWithNoShow() {
  const seed = createFixtureState();
  const match = seed.matches.find((entry) => entry.hostId === seed.currentUserId)!;
  match.status = "completed";
  match.kickoffAt = new Date(seed.now.getTime() - 2 * 60 * 60_000).toISOString();
  match.endedAt = new Date(seed.now.getTime() - 60 * 60_000).toISOString();
  const viewer = match.players.find((player) => player.userId === seed.currentUserId)!;
  viewer.checkedInAt = viewer.checkedInAt ?? new Date().toISOString();
  viewer.attendance = "present";
  const subject = match.players.find((player) => player.userId !== seed.currentUserId)!;
  subject.attendance = "no_show";
  return { seed, matchId: match.id, subjectId: subject.id };
}

describe("vouchForPlayer", () => {
  it("clears the no-show, which is the whole point of the route", async () => {
    const { seed, matchId, subjectId } = completedWithNoShow();
    const api = createMockApi(seed);

    const match = await api.vouchForPlayer(matchId, subjectId);

    const subject = match.players.find((player) => player.id === subjectId);
    expect(subject!.attendance).not.toBe("no_show");
  });

  /**
   * Not an error. `decideVouch` returns `already_resolved` and writes nothing, so a second
   * tap on somebody another player just vouched for is a no-op — the honest answer, since
   * what the caller wanted is already true.
   */
  it("leaves an already-resolved attendance exactly as it was", async () => {
    const { seed, matchId, subjectId } = completedWithNoShow();
    // `late` rather than `present`: a value vouching would never produce, so overwriting it
    // is visible. An earlier version of this test asserted only that the call resolved,
    // which is true whether it no-ops or overwrites — it could not distinguish the two
    // states it named, and a mutation that overwrote the record passed it happily.
    seed.matches
      .find((entry) => entry.id === matchId)!
      .players.find((player) => player.id === subjectId)!.attendance = "late";
    const api = createMockApi(seed);

    const match = await api.vouchForPlayer(matchId, subjectId);

    const subject = match.players.find((player) => player.id === subjectId);
    expect(subject!.attendance).toBe("late");
  });

  it("refuses before the match is over, when there is nothing to correct", async () => {
    const { seed, matchId, subjectId } = completedWithNoShow();
    seed.matches.find((entry) => entry.id === matchId)!.status = "filling";
    seed.matches.find(entry => entry.id === matchId)!.kickoffAt = new Date(seed.now.getTime() + 60 * 60_000).toISOString();
    seed.matches.find(entry => entry.id === matchId)!.endedAt = null;
    const api = createMockApi(seed);

    await expectCode(api.vouchForPlayer(matchId, subjectId), "rsvp_closed");
  });

  it("refuses once settled, because the ratings are published", async () => {
    const { seed, matchId, subjectId } = completedWithNoShow();
    seed.matches.find((entry) => entry.id === matchId)!.status = "settled";
    const api = createMockApi(seed);

    await expectCode(api.vouchForPlayer(matchId, subjectId), "rsvp_closed");
  });

  /** Vouching for yourself is asserting the thing the mark exists because it was doubted. */
  it("refuses vouching for yourself", async () => {
    const seed = createFixtureState();
    const match = seed.matches.find((entry) => entry.hostId === seed.currentUserId)!;
    match.status = "completed";
  match.kickoffAt = new Date(seed.now.getTime() - 2 * 60 * 60_000).toISOString();
  match.endedAt = new Date(seed.now.getTime() - 60 * 60_000).toISOString();
    const self = match.players.find((player) => player.userId === seed.currentUserId)!;
    self.attendance = "no_show";
    const api = createMockApi(seed);

    await expectCode(api.vouchForPlayer(match.id, self.id), "forbidden");
  });

  /** Somebody who did not check in has no more standing than the record already has. */
  it("allows a squad controller who did not check in", async () => {
    const { seed, matchId, subjectId } = completedWithNoShow();
    const match = seed.matches.find((entry) => entry.id === matchId)!;
    match.hostId = "10000000-0000-4000-8000-000000000009";
    const viewer = match.players.find((player) => player.userId === seed.currentUserId);
    if (viewer) {
      viewer.checkedInAt = null;
      viewer.attendance = "unknown";
    }
    const api = createMockApi(seed);

    expect((await api.vouchForPlayer(matchId, subjectId)).players.find(player => player.id === subjectId)?.attendance).not.toBe("no_show");
  });

  it("says not_found for a player who is not on the match", async () => {
    const { seed, matchId } = completedWithNoShow();
    const api = createMockApi(seed);

    await expectCode(
      api.vouchForPlayer(matchId, "50000000-0000-4000-8000-000000000999"),
      "not_found",
    );
  });
});


it('defaults to planned arrival, corrects it, and keeps self check-ins uneditable', async () => {
  const { seed, matchId, subjectId } = completedWithNoShow();
  const match = seed.matches.find(row => row.id === matchId)!, subject = match.players.find(row => row.id === subjectId)!;
  subject.arrangedArrivalAt = new Date(Date.parse(match.kickoffAt) + 30 * 60_000).toISOString();
  const api = createMockApi(seed), vouched = await api.vouchForPlayer(matchId, subjectId);
  expect(vouched.players.find(row => row.id === subjectId)?.checkedInAt).toBe(subject.arrangedArrivalAt);
  const corrected = await api.correctVouchedArrival(matchId, subjectId, { arrivedAt: match.kickoffAt });
  expect(corrected.players.find(row => row.id === subjectId)?.checkedInAt).toBe(match.kickoffAt);
  const self = match.players.find(row => row.userId === seed.currentUserId)!;
  await expectCode(api.correctVouchedArrival(matchId, self.id, { arrivedAt: match.kickoffAt }), 'forbidden');
});
