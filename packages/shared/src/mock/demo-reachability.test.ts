import { describe, expect, it } from "vitest";

import { RECENT_WINDOW_MS, showsInRecent } from "../match-rules";
import { createMockApi, createReviewFixtureState } from "./index";

const ANCHOR = new Date("2028-01-09T06:00:00.000Z");

describe("running demo reachability", () => {
  it("offers a recent completed match that the viewer can rate", async () => {
    const api = createMockApi(createReviewFixtureState(ANCHOR));
    const matches = await api.listMatches();
    const completed = matches.find((match) => match.status === "completed");

    expect(completed).toBeDefined();
    expect(completed && showsInRecent(completed, ANCHOR)).toBe(true);
    expect(ANCHOR.getTime() - new Date(completed?.kickoffAt ?? 0).getTime())
      .toBeLessThanOrEqual(RECENT_WINDOW_MS);
    expect(completed?.viewer).toMatchObject({
      canRate: true,
      hasRatedTeammates: false,
      hasCheckedIn: true,
    });

    const detail = await api.getMatch(completed?.id ?? "");
    const viewer = await api.me();
    expect(new Date(detail.lockedAt ?? 0).getTime()).toBeLessThan(new Date(detail.kickoffAt).getTime());
    const rateablePeers = detail.players.filter((player) =>
      player.userId !== viewer.id && player.userId !== null && player.checkedInAt !== null,
    );
    expect(rateablePeers.length).toBeGreaterThan(0);

    const firstPeer = rateablePeers[0];
    if (!firstPeer) throw new Error("Review fixture needs a checked-in teammate");
    await api.ratePlayer(detail.id, firstPeer.id, { stars: 4.5 });
    expect((await api.getMatch(detail.id)).viewer).toMatchObject({
      hasRatedTeammates: true,
      ratingsGiven: [{ playerId: firstPeer.id, stars: 4.5 }],
    });
  });

  it("offers a match in the check-in window and honestly bypasses only its geofence", async () => {
    const api = createMockApi(createReviewFixtureState(ANCHOR));
    const open = (await api.listMatches()).find((match) => match.viewer.canCheckIn);

    expect(open).toBeDefined();
    expect(new Date(open?.kickoffAt ?? 0).getTime() - ANCHOR.getTime()).toBe(10 * 60_000);

    const checkedIn = await api.checkIn(open?.id ?? "", {
      // Deliberately nowhere near Michigan, and with no usable accuracy. This is the actual
      // reviewer path the default strict mock would refuse.
      lat: 0,
      lng: 0,
      accuracyM: null,
    });
    expect(checkedIn).toMatchObject({
      checkInVerificationSkipped: true,
      viewer: { canCheckIn: false, hasCheckedIn: true, attendance: "present" },
    });
  });
});
