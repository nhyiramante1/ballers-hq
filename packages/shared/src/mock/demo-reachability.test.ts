import { describe, expect, it } from "vitest";

import { RECENT_WINDOW_MS, showsInRecent } from "../match-rules";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "../squad";
import { createMockApi, createReviewFixtureState } from "./index";

const ANCHOR = new Date("2028-01-09T06:00:00.000Z");

describe("running demo reachability", () => {
  it("offers a recent completed match that the viewer can rate", async () => {
    const api = createMockApi(createReviewFixtureState(ANCHOR));
    const matches = await api.listMatches();
    // The first completed match demonstrates revealed ratings; the separate open fixture is rateable.
    const completed = matches.find((match) => match.status === "completed" && match.viewer.canRate);

    expect(completed).toBeDefined();
    expect(completed && showsInRecent(completed, ANCHOR)).toBe(true);
    expect(ANCHOR.getTime() - new Date(completed?.kickoffAt ?? 0).getTime())
      .toBeLessThanOrEqual(RECENT_WINDOW_MS);
    expect(completed?.viewer).toMatchObject({
      canRate: true,
      hasRatedTeammates: false,
      hasCheckedIn: true,
      ratingsReceivedCount: 2,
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

/**
 * **CV-147.** The demo used to call its main squad `LEGACY_SQUAD_NAME` — the app's own name — so
 * the first thing anybody opening it saw was a squad called Calvin Ballers inside an app called
 * Calvin Ballers. The owner asked for names that read as somebody's actual five-a-side group.
 *
 * Asserted as a *rule* rather than against the two chosen strings, because the strings are meant
 * to be easy to change and a test pinning them would only make changing them noisy. What must not
 * come back is the app's name on a demo squad.
 */
describe("the demo's squads are not named after the app", () => {
  it("never shows a squad called by the app's own name", async () => {
    const api = createMockApi(createReviewFixtureState(new Date("2026-08-28T18:00:00.000Z")));

    const mine = await api.listMySquads();
    expect(mine.length).toBeGreaterThan(0);
    for (const squad of mine) {
      expect(squad.name).not.toBe(LEGACY_SQUAD_NAME);
    }
    for (const match of await api.listMatches()) {
      expect(match.squad.name).not.toBe(LEGACY_SQUAD_NAME);
    }
  });

  /**
   * The rename is display-name only, so the handle is unchanged. Asserted because the fixture
   * squad ref and the squad record have to keep agreeing on it — **not** because the handle
   * protects the squad from being left. It does not: `canLeaveSquad` returns `true` for
   * everything, CV-67's guard having been removed once joining became explicit.
   */
  it("changes only the display name, leaving the handle alone", async () => {
    const api = createMockApi(createReviewFixtureState(new Date("2026-08-28T18:00:00.000Z")));
    const [main] = await api.listMySquads();

    expect(main?.handle).toBe(LEGACY_SQUAD_HANDLE);
    expect(main?.name).not.toBe(LEGACY_SQUAD_NAME);
  });

  /**
   * **CV-154.** The ratings you were given were computed on both server and mock and rendered by
   * nothing. Reveal is a *timestamp*, not a status — the mock used to ask `status === "settled"`,
   * and no home list renders a settled match, so the revealed state was unreachable in the demo
   * while production reached it on `completed` matches Recent shows for 48 hours.
   *
   * The route this pins is the one a person walks: Home → Recent → open the completed match.
   */
  it("reveals the ratings the viewer received on the match Recent already lists", async () => {
    const seed = createReviewFixtureState(ANCHOR);
    const api = createMockApi(seed);
    const matches = await api.listMatches();
    const completed = matches.find((match) => match.status === "completed");

    expect(completed && showsInRecent(completed, ANCHOR)).toBe(true);

    const detail = await api.getMatch(completed!.id);
    expect(detail.viewer).toMatchObject({ canRate: false, ratingsReceivedCount: null });
    expect(detail.ratingReceived).toMatchObject({ status: "revealed" });
    if (detail.ratingReceived?.status !== "revealed") throw new Error("expected a revealed result");
    expect(detail.ratingReceived.raterNames).toHaveLength(3);
    expect(detail.ratingReceived.averageStars).toBeGreaterThan(0);
  });
});
