import { describe, expect, it } from "vitest";
import { matchDetailSchema } from "../contract";
import { RATING_WINDOW_MS } from '../types';
import { confirmedCount } from "../match-rules";
import { createFixtureState, createMockApi } from "./index";
import type { MockState } from "./fixtures";

/**
 * `cancelMatch` and `approveGuest` — the two operations CV-22 found had a complete, tested
 * server path, a contract route, and no client able to reach either.
 *
 * **The mock is the specification the server has to agree with.** CB-22 exists because the
 * two drifted once, and §2 rule 3 now requires them to move together. So these assert the
 * mock against the server's own decision functions rather than against what felt right:
 * `decideGuestApproval` in `apps/web/src/server/match/guest.ts` and
 * `assertCancellationAllowed` in `apps/web/src/server/qstash/service.ts`. Where a case below
 * looks arbitrary, it is copied from one of those.
 */

/** The fixtures seed `currentUserId` and `hostId` to the same player, so the viewer hosts. */
function hostedState(): MockState {
  const seed = createFixtureState();
  for (const match of seed.matches) match.hostId = seed.currentUserId;
  return seed;
}

function matchWithStatus(status: MockState["matches"][number]["status"]): MockState {
  const seed = hostedState();
  const match = seed.matches[0];
  if (!match) throw new Error("fixtures have no matches");
  match.status = status;
  return seed;
}

function firstMatchId(seed: MockState): string {
  const id = seed.matches[0]?.id;
  if (id === undefined) throw new Error("fixtures have no matches");
  return id;
}

describe("cancelMatch", () => {
  it("preserves the separate organiser draft-withdrawal exception without exposing published-match actions", async () => {
    const seed = hostedState();
    const match = seed.matches[0]!;
    match.status = "draft";
    match.organizerId = seed.currentUserId;
    match.kickoffAt = seed.now.toISOString();
    const api = createMockApi(seed);
    expect((await api.getMatch(match.id)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: false });
    expect((await api.cancelMatch(match.id)).status).toBe("cancelled");
  });

  it("cancels a filling match for its host", async () => {
    const seed = matchWithStatus("filling");
    const api = createMockApi(seed);

    const result = await api.cancelMatch(firstMatchId(seed));

    expect(result.status).toBe("cancelled");
  });

  it("refuses a viewer who controls neither squad nor match", async () => {
    const seed = matchWithStatus("filling");
    const match = seed.matches[0];
    if (match) match.hostId = "somebody-else";
    seed.currentUserId = "unrelated-viewer";
    const api = createMockApi(seed);

    await expect(api.cancelMatch(firstMatchId(seed))).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("is idempotent, because a host on a slow connection taps twice", async () => {
    const seed = matchWithStatus("filling");
    const api = createMockApi(seed);
    const id = firstMatchId(seed);

    await api.cancelMatch(id);
    const second = await api.cancelMatch(id);

    // The server returns early on `cancelledAt` before its own guards, so the second call
    // must not become `rsvp_closed` on the `cancelled` status the first call just set.
    expect(second.status).toBe("cancelled");
  });

  /**
   * The two cases the mock originally allowed and the server refuses.
   *
   * This is the whole reason the file exists. A host reaches for cancel precisely when a
   * match is about to start or has just started, and a mock that says yes where the server
   * says no puts a working-looking button in front of exactly that person.
   */
  it.each([
    ["draft", "Discard unpublished drafts instead of cancelling them"],
    ["live", "This match can no longer be cancelled"],
    ["completed", "This match can no longer be cancelled"],
    ["settled", "This match can no longer be cancelled"],
  ] as const)("refuses to cancel a %s match, as assertCancellationAllowed does", async (status, message) => {
    const seed = matchWithStatus(status);
    const api = createMockApi(seed);

    await expect(api.cancelMatch(firstMatchId(seed))).rejects.toMatchObject({
      code: "rsvp_closed",
      message,
    });
  });
});

describe("endMatch", () => {
  it.each(["owner", "manager", "member"] as const)("uses %s authority rather than host identity across controller actions", async role => {
    const seed = hostedState();
    const match = seed.matches[0]!;
    const squad = seed.squads.find(candidate => candidate.id === match.squad.id)!;
    match.hostId = "another-host";
    squad.memberRoles = { ...squad.memberRoles, [seed.currentUserId]: role };
    match.status = "filling";
    match.lockedAt = null;
    match.endedAt = null;
    match.kickoffAt = new Date(seed.now.getTime() + 60_000).toISOString();
    const before = createMockApi(seed);
    expect((await before.getMatch(match.id)).viewer.canCancelMatch).toBe(role !== "member");
    if (role === "member") await expect(before.cancelMatch(match.id)).rejects.toMatchObject({ code: "forbidden" });
    else expect((await before.cancelMatch(match.id)).status).toBe("cancelled");
    match.kickoffAt = seed.now.toISOString();
    const during = createMockApi(seed);
    expect((await during.getMatch(match.id)).viewer).toMatchObject({ canEndMatch: role !== "member", canMarkNotPlayed: role !== "member" });
    if (role === "member") {
      await expect(during.endMatch(match.id)).rejects.toMatchObject({ code: "forbidden" });
      await expect(during.setMatchNotPlayed(match.id)).rejects.toMatchObject({ code: "forbidden" });
    } else {
      expect((await during.endMatch(match.id)).status).toBe("completed");
      expect((await during.setMatchNotPlayed(match.id)).status).toBe("cancelled");
    }
  });

  it.each([90, 180])("uses the clock for never-locked %s-minute matches and denies cancellation from kickoff", async durationMin => {
    const seed = hostedState();
    const match = seed.matches[0]!;
    match.status = "filling";
    match.lockedAt = null;
    match.durationMin = durationMin;
    match.kickoffAt = seed.now.toISOString();
    match.endedAt = null;
    const api = createMockApi(seed);
    const detail = await api.getMatch(match.id);
    expect(detail.status).toBe("live");
    expect(detail.viewer).toMatchObject({ canCancelMatch: false, canEndMatch: true, canMarkNotPlayed: true });
    await expect(api.cancelMatch(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });
    expect(await api.endMatch(match.id)).toMatchObject({ status: "completed", endedAt: seed.now.toISOString() });
  });

  it("rejects cancellation on a stale filling match after kickoff without a preceding read", async () => {
    const seed = hostedState();
    seed.matches[0]!.status = "filling";
    seed.matches[0]!.kickoffAt = seed.now.toISOString();
    await expect(createMockApi(seed).cancelMatch(firstMatchId(seed))).rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it("can end a stale unlocked match without a preceding read", async () => {
    const seed = hostedState();
    seed.matches[0]!.status = "filling";
    seed.matches[0]!.endedAt = null;
    seed.matches[0]!.kickoffAt = seed.now.toISOString();
    expect((await createMockApi(seed).endMatch(firstMatchId(seed))).status).toBe("completed");
  });

  it("stops manual Full time at the safety close and keeps not played available", async () => {
    const seed = hostedState();
    const match = seed.matches[0]!;
    match.status = "filling";
    match.endedAt = null;
    match.durationMin = 180;
    match.kickoffAt = new Date(seed.now.getTime() - 180 * 60_000).toISOString();
    const api = createMockApi(seed);
    await expect(createMockApi(seed).endMatch(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await api.getMatch(match.id)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: true });
    await expect(api.endMatch(match.id)).resolves.toMatchObject({ status: "completed" });
    expect((await api.setMatchNotPlayed(match.id)).status).toBe("cancelled");
    await expect(api.endMatch(match.id)).rejects.toMatchObject({ code: "rsvp_closed" });
  });

  function liveHostedState(): MockState {
    const seed = hostedState();
    const match = seed.matches[0];
    if (!match) throw new Error("fixtures have no matches");
    match.kickoffAt = new Date(seed.now.getTime() - 20 * 60_000).toISOString();
    match.durationMin = 90;
    match.status = "live";
    match.endedAt = null;
    return seed;
  }

  it("ends a live match once and opens its completed state immediately", async () => {
    const seed = liveHostedState();
    const api = createMockApi(seed);
    const id = firstMatchId(seed);

    const ended = await api.endMatch(id);
    const repeated = await api.endMatch(id);

    expect(ended).toMatchObject({ status: "completed", endedAt: seed.now.toISOString(),
      ratingsRevealAt: new Date(seed.now.getTime() + RATING_WINDOW_MS).toISOString() });
    expect(repeated.endedAt).toBe(ended.endedAt);
  });

  it("attributes the whistle, permits undo once and can end again with a new timestamp", async () => {
    const seed = liveHostedState();
    const api = createMockApi(seed); const id = firstMatchId(seed);
    const ended = await api.endMatch(id);
    expect(ended.endedBy).toMatchObject({ userId: seed.currentUserId, automatic: false });
    expect(ended.viewer.canUndoFullTime).toBe(true);
    expect((await api.listMatches()).find(match => match.id === id)?.endedBy).toEqual(ended.endedBy);
    api.advanceTo(new Date(seed.now.getTime() + 4 * 60_000));
    expect(await api.undoFullTime(id)).toMatchObject({ status: "live", endedAt: null, endedBy: null,
      ratingsRevealAt: new Date(Date.parse(ended.kickoffAt) + ended.durationMin * 60_000 + RATING_WINDOW_MS).toISOString() });
    expect(await api.undoFullTime(id)).toMatchObject({ status: "live", endedAt: null });
    expect((await api.endMatch(id)).endedAt).toBe(new Date(seed.now.getTime() + 4 * 60_000).toISOString());
  });

  it("refuses undo at exactly five minutes and never offers it for automatic close", async () => {
    const seed = liveHostedState(); const id = firstMatchId(seed);
    const api = createMockApi(seed); await api.endMatch(id);
    api.advanceTo(new Date(seed.now.getTime() + 5 * 60_000));
    expect((await api.getMatch(id)).viewer.canUndoFullTime).toBe(false);
    await expect(api.undoFullTime(id)).rejects.toMatchObject({ code: "rsvp_closed" });
    seed.matches[0]!.durationMin = 180;
    const automatic = createMockApi(seed);
    automatic.advanceTo(new Date(Date.parse(seed.matches[0]!.kickoffAt) + 180 * 60_000));
    expect((await automatic.getMatch(id)).endedBy?.automatic).toBe(true);
    await expect(automatic.undoFullTime(id)).rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it("refuses a viewer who controls neither side", async () => {
    const seed = liveHostedState();
    const match = seed.matches[0];
    if (match) match.hostId = "somebody-else";
    seed.currentUserId = "unrelated-viewer";
    await expect(createMockApi(seed).endMatch(firstMatchId(seed)))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("keeps old payloads safe by defaulting the additive fields", () => {
    const seed = hostedState();
    const match = seed.matches[0];
    if (!match) throw new Error("fixtures have no matches");
    const legacy = JSON.parse(JSON.stringify(match)) as Record<string, unknown>;
    delete legacy.endedAt;
    const viewer = legacy.viewer as Record<string, unknown>;
    delete viewer.canEndMatch;
    delete viewer.canCancelMatch;

    expect(matchDetailSchema.parse(legacy)).toMatchObject({
      endedAt: null,
      viewer: { canEndMatch: false, canCancelMatch: false },
    });
  });
});

describe("approveGuest", () => {
  /** Adds a pending web guest and returns its roster id. */
  function withPendingGuest(seed: MockState, overrides: { isVerified?: boolean } = {}): string {
    const match = seed.matches[0];
    if (!match) throw new Error("fixtures have no matches");
    const id = "guest-row-1";
    match.players.push({
      id,
      userId: null,
      displayName: "Kwesi Boateng",
      avatarUrl: null,
      rsvp: "in",
      rsvpAt: new Date(seed.now).toISOString(),
      source: "web_guest",
      isVerified: overrides.isVerified ?? false,
      checkedInAt: null,
      attendance: "unknown",
      team: null,
      lineupSlot: null,
      badge: "new",
    });
    return id;
  }

  it("verifies a pending guest and moves them out of the pending count", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed);
    const api = createMockApi(seed);
    const before = await api.getMatch(firstMatchId(seed));
    // Relative, not absolute: the fixture match already carries a pending guest of its own,
    // and pinning the literal count would assert the fixture rather than the behaviour.
    expect(before.counts.guestsPending).toBeGreaterThan(0);

    const after = await api.approveGuest(firstMatchId(seed), guestId);

    expect(after.players.find((player) => player.id === guestId)?.isVerified).toBe(true);
    // The two counts that must move together, and the invariant the whole product rests on:
    // an approved guest becomes confirmed, and is never counted in both.
    expect(after.counts.guestsPending).toBe(before.counts.guestsPending - 1);
    expect(after.counts.confirmed).toBe(before.counts.confirmed + 1);
  });

  it("lets a non-host home manager approve and exposes the server capability", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed);
    const match = seed.matches[0];
    const home = seed.squads.find((squad) => squad.id === match?.squad.id);
    if (!match || !home) throw new Error("fixtures have no home match");
    match.hostId = "somebody-else";
    home.memberRoles = { ...home.memberRoles, [seed.currentUserId]: "manager" };
    const api = createMockApi(seed);

    expect((await api.getMatch(match.id)).viewer.canManageGuests).toBe(true);
    await expect(api.approveGuest(match.id, guestId)).resolves.toMatchObject({
      players: expect.arrayContaining([expect.objectContaining({ id: guestId, isVerified: true })]),
    });
  });

  it("refuses an ordinary member who is not the caller", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed);
    const match = seed.matches[0];
    const home = seed.squads.find((squad) => squad.id === match?.squad.id);
    if (!match || !home) throw new Error("fixtures have no home match");
    match.hostId = "somebody-else";
    home.memberRoles = { ...home.memberRoles, [seed.currentUserId]: "member" };

    expect((await createMockApi(seed).getMatch(match.id)).viewer.canManageGuests).toBe(false);
    await expect(createMockApi(seed).approveGuest(match.id, guestId))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("is idempotent for a guest who is already approved", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed, { isVerified: true });
    const api = createMockApi(seed);

    const result = await api.approveGuest(firstMatchId(seed), guestId);

    // `decideGuestApproval` returns "already_approved" rather than throwing.
    expect(result.players.find((player) => player.id === guestId)?.isVerified).toBe(true);
  });

  /**
   * Scoped to `web_guest`, matching the server's query, which filters
   * `eq(matchPlayers.source, "web_guest")` rather than looking up any roster row.
   *
   * A member is not a pending guest. Approving one through this path would be a different
   * operation wearing this one's name, and it would silently verify somebody the host never
   * reviewed.
   */
  it("will not approve a roster member who is not a web guest", async () => {
    const seed = matchWithStatus("filling");
    const member = seed.matches[0]?.players.find((player) => player.source === "app");
    if (!member) throw new Error("fixtures have no app-sourced player");
    const api = createMockApi(seed);

    await expect(api.approveGuest(firstMatchId(seed), member.id)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("approves an off-app guest onto the bench when the pitch is full", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed);
    const match = seed.matches[0];
    if (match) {
      // Arrangement: stage a full one-roster match. The assertion is the confirmed bench result.
      match.opponentName = "Northside FC";
      match.maxPlayers = confirmedCount(match.players);
    }
    const api = createMockApi(seed);

    const result = await api.approveGuest(firstMatchId(seed), guestId);
    expect(result.players.find((player) => player.id === guestId))
      .toMatchObject({ isVerified: true, team: null, lineupSlot: null });
  });

  it("approves a squad-v-squad guest onto its own bench at the cap", async () => {
    const seed = matchWithStatus("filling");
    const guestId = withPendingGuest(seed);
    const match = seed.matches[0];
    const home = seed.squads[0];
    if (!match || !home) throw new Error("fixtures have no match or squad");
    const away = {
      ...home,
      id: "away-squad",
      name: "Away FC",
      normalizedHandle: "away-fc",
      memberIds: [],
    };
    seed.squads.push(away);
    match.awaySquad = {
      id: away.id,
      name: away.name,
      timezone: away.timezone,
      crest: away.crest,
    };
    match.opponentResponse = { status: "accepted", respondedAt: seed.now.toISOString() };
    match.maxPlayers = confirmedCount(match.players);

    const result = await createMockApi(seed).approveGuest(match.id, guestId);
    expect(result.players.find((player) => player.id === guestId))
      .toMatchObject({ isVerified: true, rsvp: "in", team: null, lineupSlot: null });
  });

  it.each([
    ["cancelled", "match_cancelled"],
    ["completed", "rsvp_closed"],
    ["settled", "rsvp_closed"],
  ] as const)("refuses approval on a %s match", async (status, code) => {
    const seed = matchWithStatus(status);
    const guestId = withPendingGuest(seed);
    const api = createMockApi(seed);

    await expect(api.approveGuest(firstMatchId(seed), guestId)).rejects.toMatchObject({ code });
  });
});

describe("rejectGuest", () => {
  function addPendingGuest(seed: MockState, isVerified = false): string {
    const match = seed.matches[0];
    if (!match) throw new Error("fixtures have no matches");
    const id = "guest-to-reject";
    match.players.push({
      id, userId: null, displayName: "The Entered Guest Name", avatarUrl: null,
      rsvp: "in", rsvpAt: new Date(seed.now).toISOString(), source: "web_guest",
      isVerified, checkedInAt: null, attendance: "unknown", team: null,
      lineupSlot: null, badge: "new",
    });
    return id;
  }

  it("removes a still-pending request without changing the confirmed count", async () => {
    const seed = matchWithStatus("filling");
    const guestId = addPendingGuest(seed);
    const api = createMockApi(seed);
    const before = await api.getMatch(firstMatchId(seed));
    const after = await api.rejectGuest(firstMatchId(seed), guestId);

    expect(after.players.some((player) => player.id === guestId)).toBe(false);
    expect(after.counts.guestsPending).toBe(before.counts.guestsPending - 1);
    expect(after.counts.confirmed).toBe(before.counts.confirmed);
  });

  it("lets a non-host home owner reject the request", async () => {
    const seed = matchWithStatus("filling");
    const guestId = addPendingGuest(seed);
    const match = seed.matches[0];
    const home = seed.squads.find((squad) => squad.id === match?.squad.id);
    if (!match || !home) throw new Error("fixtures have no home match");
    match.hostId = "somebody-else";
    home.memberRoles = { ...home.memberRoles, [seed.currentUserId]: "owner" };

    const result = await createMockApi(seed).rejectGuest(match.id, guestId);

    expect(result.players.some((player) => player.id === guestId)).toBe(false);
  });

  it("refuses an unauthorized member and an already-approved guest", async () => {
    const nonHost = matchWithStatus("filling");
    const pendingId = addPendingGuest(nonHost);
    nonHost.matches[0]!.hostId = "somebody-else";
    nonHost.squads[0]!.memberRoles = {
      ...nonHost.squads[0]!.memberRoles,
      [nonHost.currentUserId]: "member",
    };
    await expect(createMockApi(nonHost).rejectGuest(firstMatchId(nonHost), pendingId))
      .rejects.toMatchObject({ code: "forbidden" });

    const approved = matchWithStatus("filling");
    const approvedId = addPendingGuest(approved, true);
    await expect(createMockApi(approved).rejectGuest(firstMatchId(approved), approvedId))
      .rejects.toMatchObject({ code: "forbidden" });
  });
});
