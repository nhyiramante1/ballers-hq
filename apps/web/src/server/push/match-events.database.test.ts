import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { and, eq } from "drizzle-orm";
import {
  competitions,
  matchPlayers,
  matches,
  pendingModeNotifications,
  profiles,
  pushTokens,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { matchTitle } from "@campus-ball/shared/match-title";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tapInAsGuest } from "../match/guest";
import { createMatchService } from "../match/service";
import * as qstashClient from "../qstash/client";
import * as qstashService from "../qstash/service";
import * as runtime from "./runtime";
import type { ApnsSender, PushNotification } from "./apns";
import {
  notifyGuestRequest,
  notifyHostTransferred,
  notifyLineupFinalized,
  notifyLineupReleased,
  notifyMatchCancelled,
  notifyMatchCreated,
  notifyMatchLocked,
  notifySquadMatchDeclined,
  notifySquadMatchAccepted,
  notifySquadMatchInvited,
} from "./match-events";
import { eligibleNotificationUserIds, flushPendingModeNotifications } from "./transactional";

describe("match notification title", () => {
  it("uses the venue for an in-squad match and both squads for a challenge", () => {
    expect(matchTitle({
      venue: { name: "Phi Chi Field" },
      squad: { name: "Riverside FC" },
      awaySquad: null,
    })).toBe("Phi Chi Field");
    expect(matchTitle({
      venue: { name: "Phi Chi Field" },
      squad: { name: "Riverside FC" },
      awaySquad: { name: "Eastside United" },
    })).toBe("Riverside FC vs Eastside United");
  });
});

describe("transactional match notifications against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

  function sender() {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const send: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };
    return { send, calls };
  }

  async function player(name: string, enabled = true) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    await harness.db.insert(profiles).values({
      userId: user.id,
      displayName: name,
      matchNotificationsEnabled: enabled,
    });
    await harness.db.insert(pushTokens).values({
      userId: user.id,
      token: `token-${name}`,
      platform: "ios",
    });
    return user;
  }

  it("gates each optional category behind its switch and master, but never required service", async () => {
    const member = await player("Preferences");
    await harness.db.update(profiles).set({ resultsNotificationsEnabled: false })
      .where(eq(profiles.userId, member.id));
    expect(await eligibleNotificationUserIds(harness.db, [member.id], "match_calls")).toEqual([member.id]);
    expect(await eligibleNotificationUserIds(harness.db, [member.id], "results")).toEqual([]);
    await harness.db.update(profiles).set({ matchNotificationsEnabled: false })
      .where(eq(profiles.userId, member.id));
    expect(await eligibleNotificationUserIds(harness.db, [member.id], "match_calls")).toEqual([]);
    expect(await eligibleNotificationUserIds(harness.db, [member.id], "required_service")).toEqual([member.id]);
  });

  async function seededMatch() {
    const host = await player("Host");
    const optedOut = await player("Quiet", false);
    const audience = await player("Audience");
    const [squad] = await harness.db.insert(squads).values({
      name: "Squad",
      normalizedHandle: `squad-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    if (!squad || !venue) throw new Error("Failed to seed match dependencies");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: host.id },
      { squadId: squad.id, userId: optedOut.id },
      { squadId: squad.id, userId: audience.id },
    ]);
    const [match] = await harness.db.insert(matches).values({
      slug: `ball-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 3_600_000),
      durationMin: 90,
      minPlayers: 2,
      status: "locked",
    }).returning();
    if (!match) throw new Error("Failed to seed match");
    await harness.db.insert(matchPlayers).values([
      { matchId: match.id, userId: host.id, rsvp: "in", source: "app", isVerified: true },
      { matchId: match.id, userId: optedOut.id, rsvp: "in", source: "app", isVerified: true },
    ]);
    return { host, optedOut, audience, squad, venue, match };
  }

  it.each(["home", "away"] as const)("public %s guest ingress dispatches to its controllers only after commit", async (side) => {
    const { match, squad, audience } = await seededMatch();
    const awayOwner = await player("PublicAwayOwner");
    const [away] = await harness.db.insert(squads).values({
      name: "Public Away", normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed away squad");
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: awayOwner.id, role: "owner" });
    await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, audience.id),
    ));
    await harness.db.update(matches).set({ awaySquadId: away.id, awaySquadAcceptedAt: new Date() }).where(eq(matches.id, match.id));
    const selected = side === "home" ? squad.id : away.id;
    const guestName = `Public ${side} guest`;
    // Keep the real transaction implementation. Observing settlement avoids a fake commit.
    const transaction = vi.spyOn(harness.db, "transaction");
    const deliveries: Array<{ tokens: readonly string[]; committed: boolean; rowPresent: boolean }> = [];
    const send: ApnsSender = async (tokens) => {
      const committed = transaction.mock.settledResults[0]?.type === "fulfilled";
      // Never query the outer connection before commit: an incorrect caller must fail,
      // not deadlock PGlite or have an assertion swallowed by best-effort notification.
      const rows = committed ? await harness.db.select().from(matchPlayers).where(and(
        eq(matchPlayers.matchId, match.id), eq(matchPlayers.guestName, guestName),
      )) : [];
      deliveries.push({ tokens, committed, rowPresent: rows.length === 1 && rows[0]?.squadId === selected && rows[0]?.isVerified === false });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(send);
    await tapInAsGuest(harness.db, match.slug, { name: guestName, squadId: selected });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ committed: true, rowPresent: true });
    expect([...deliveries[0]!.tokens].sort()).toEqual((side === "home"
      ? ["token-Host", "token-Audience"] : ["token-PublicAwayOwner"]).sort());
  });

  it("public guest ingress remains committed when its real notification transport fails", async () => {
    const { match } = await seededMatch();
    const send = vi.fn<ApnsSender>().mockRejectedValue(new Error("local transport probe"));
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(send);
    await tapInAsGuest(harness.db, match.slug, { name: "Transport guest" });
    expect(send).toHaveBeenCalledTimes(1);
    const rows = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.guestName, "Transport guest"),
    ));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ isVerified: false, rsvp: "in", squadId: null });
  });

  it("gates optional lock alerts but always sends cancellations", async () => {
    const { match } = await seededMatch();
    const fake = sender();

    await notifyMatchLocked(harness.db, fake.send, match.id);
    await notifyMatchCancelled(harness.db, fake.send, match.id);

    expect(fake.calls).toHaveLength(2);
    expect(fake.calls.map((call) => call.tokens)).toEqual([["token-Host"], ["token-Host", "token-Quiet"]]);
    expect(fake.calls[0]?.notification).toMatchObject({ title: "Match is on", slug: match.slug });
    expect(fake.calls[0]?.notification.body).toContain("Phi Chi Field");
    expect(fake.calls[1]?.notification.title).toBe("Ball called off");
    expect(fake.calls[1]?.notification.body).toContain("Phi Chi Field");
  });

  it("names squad-match notifications by the matchup rather than the venue", async () => {
    const { host, match, squad } = await seededMatch();
    const awayOwner = await player("Title Away Owner");
    const [away] = await harness.db.insert(squads).values({
      name: "Title Away",
      normalizedHandle: `title-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed title opponent");
    await harness.db.insert(squadMembers).values({
      squadId: away.id,
      userId: awayOwner.id,
      role: "owner",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));
    const fake = sender();

    await notifyMatchLocked(harness.db, fake.send, match.id);
    await notifyLineupReleased(harness.db, fake.send, match.id, [host.id]);
    await notifyMatchCancelled(harness.db, fake.send, match.id);
    await notifyHostTransferred(harness.db, fake.send, match.id, host.id, "the prior host withdrew");
    await notifyGuestRequest(harness.db, fake.send, match.id, "Ama", squad.id);

    expect(fake.calls).toHaveLength(5);
    for (const call of fake.calls) {
      expect(call.notification.body).toContain("Squad vs Title Away");
      expect(call.notification.body).not.toContain("Phi Chi Field");
    }
  });

  it("names off-app-opponent notifications by the typed matchup rather than the venue", async () => {
    const { match } = await seededMatch();
    await harness.db.update(matches).set({ opponentName: "Northside FC" }).where(eq(matches.id, match.id));
    const fake = sender();

    await notifyMatchLocked(harness.db, fake.send, match.id);
    await notifyMatchCancelled(harness.db, fake.send, match.id);

    expect(fake.calls).toHaveLength(2);
    for (const call of fake.calls) {
      expect(call.notification.body).toContain("Squad vs Northside FC");
      expect(call.notification.body).not.toContain("Phi Chi Field");
    }
  });

  it("tells the new host why ownership changed", async () => {
    const { host, match } = await seededMatch();
    const fake = sender();

    await notifyHostTransferred(
      harness.db,
      fake.send,
      match.id,
      host.id,
      "the previous host dropped out",
    );

    expect(fake.calls[0]?.notification.body).toContain("previous host dropped out");
  });

  it("announces a new match to opted-in squadmates but not its creator", async () => {
    const { host, match } = await seededMatch();
    const fake = sender();

    await notifyMatchCreated(harness.db, fake.send, match.id, host.id);

    expect(fake.calls[0]?.tokens).toEqual(["token-Audience"]);
    expect(fake.calls[0]?.notification).toMatchObject({
      title: "New ball called",
      slug: match.slug,
    });
  });

  it("keeps a suppressed playing notification until a marked account returns to playing", async () => {
    const { host, audience, match } = await seededMatch();
    await harness.db.update(profiles).set({ appMode: "organizing" })
      .where(eq(profiles.userId, audience.id));
    await harness.db.update(pushTokens).set({ clientBuild: "20" })
      .where(eq(pushTokens.userId, audience.id));
    const fake = sender();

    const suppressed = await notifyMatchCreated(harness.db, fake.send, match.id, host.id);
    expect(suppressed).toEqual({ sent: 0, failed: 0, retired: 0 });
    expect(fake.calls).toHaveLength(0);
    const waiting = await harness.db.select().from(pendingModeNotifications)
      .where(eq(pendingModeNotifications.userId, audience.id));
    expect(waiting).toMatchObject([{ mode: "playing", matchId: match.id }]);

    await harness.db.update(profiles).set({ appMode: "playing" })
      .where(eq(profiles.userId, audience.id));
    await flushPendingModeNotifications(harness.db, fake.send, audience.id, "playing");
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      tokens: ["token-Audience"],
      notification: { title: "New ball called", mode: "playing" },
    });
    expect(await harness.db.select().from(pendingModeNotifications)
      .where(eq(pendingModeNotifications.userId, audience.id))).toHaveLength(0);
  });

  it("keeps an unmarked build 19 device in playing delivery after another client switches", async () => {
    const { host, audience, match } = await seededMatch();
    await harness.db.update(profiles).set({ appMode: "organizing" })
      .where(eq(profiles.userId, audience.id));
    const fake = sender();

    await notifyMatchCreated(harness.db, fake.send, match.id, host.id);

    expect(fake.calls[0]?.tokens).toEqual(["token-Audience"]);
    expect(await harness.db.select().from(pendingModeNotifications)
      .where(eq(pendingModeNotifications.userId, audience.id))).toHaveLength(0);
  });

  it("delivers a confirmed player's own match across modes by default", async () => {
    const { host, match } = await seededMatch();
    await harness.db.update(profiles).set({ appMode: "organizing" })
      .where(eq(profiles.userId, host.id));
    await harness.db.update(pushTokens).set({ clientBuild: "20" })
      .where(eq(pushTokens.userId, host.id));
    const fake = sender();

    await notifyMatchLocked(harness.db, fake.send, match.id);

    expect(fake.calls[0]).toMatchObject({
      tokens: ["token-Host"],
      notification: { mode: "playing" },
    });
  });

  async function acceptingWorld(organizer = false) {
    const base = await seededMatch();
    const awayOwner = await player("AcceptanceOwner");
    const awayOnly = await player("AcceptanceMember");
    const awayQuiet = await player("AcceptanceQuiet", false);
    const categoryQuiet = await player("AcceptanceCategoryQuiet");
    await harness.db.update(profiles).set({ matchCallsNotificationsEnabled: false })
      .where(eq(profiles.userId, categoryQuiet.id));
    const [away] = await harness.db.insert(squads).values({
      name: "Away United", normalizedHandle: `accept-away-${crypto.randomUUID().slice(0, 8)}`, createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.insert(squadMembers).values([
      { squadId: away.id, userId: awayOwner.id, role: "owner" },
      { squadId: away.id, userId: awayOnly.id, role: "member" },
      { squadId: away.id, userId: awayQuiet.id, role: "member" },
      { squadId: away.id, userId: categoryQuiet.id, role: "member" },
      { squadId: away.id, userId: base.audience.id, role: "member" },
    ]);
    await harness.db.update(squadMembers).set({ role: "owner" }).where(and(
      eq(squadMembers.squadId, base.squad.id), eq(squadMembers.userId, base.host.id),
    ));
    const neutral = organizer ? await player("NeutralOrganizer") : null;
    await harness.db.update(matches).set({
      status: organizer ? "draft" : "filling", lockedAt: null, awaySquadId: away.id,
      organizerUserId: neutral?.id ?? null, homeMinPlayers: organizer ? null : 2,
      homeSharesLineup: organizer ? null : true, awaySharesLineup: organizer ? null : true,
      homeSquadAcceptedAt: null, awaySquadAcceptedAt: null,
    }).where(eq(matches.id, base.match.id));
    return { ...base, away, awayOwner, awayOnly, neutral };
  }

  it("announces a committed ordinary acceptance only to away-only members, once, honoring preferences", async () => {
    const world = await acceptingWorld();
    const transaction = vi.spyOn(harness.db, "transaction");
    const fake = sender();
    const observations: boolean[] = [];
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(async (tokens, notification) => {
      const committed = transaction.mock.settledResults[0]?.type === "fulfilled";
      observations.push(committed);
      if (committed) {
        const [saved] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
        observations.push(saved?.awaySquadAcceptedAt !== null);
      }
      return fake.send(tokens, notification);
    });
    const service = createMatchService(harness.db);
    const accepted = await service.acceptSquadMatch(world.match.id, world.awayOwner.id, { awayMinPlayers: 2 });
    expect(accepted.status).toBe("filling"); // Announcement does not depend on locking.
    expect(observations).toEqual([true, true]);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      tokens: ["token-AcceptanceMember"],
      notification: { title: "New ball called", slug: world.match.slug, mode: "playing" },
    });
    expect(fake.calls[0]?.notification.body).toContain("Squad vs Away United needs players");
    await expect(service.acceptSquadMatch(world.match.id, world.awayOwner.id, { awayMinPlayers: 2 }))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect(fake.calls).toHaveLength(1);
  });

  it.each(["home", "away"] as const)("announces both squads once when organizer fixture publishes, %s accepts first", async first => {
    const world = await acceptingWorld(true);
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    const service = createMatchService(harness.db);
    const sides = {
      home: { actor: world.host.id, squad: world.squad.id },
      away: { actor: world.awayOwner.id, squad: world.away.id },
    };
    const last = first === "home" ? "away" : "home";
    const initial = await service.acceptSquadMatch(world.match.id, sides[first].actor, {
      actingSquadId: sides[first].squad, minPlayers: 2,
    });
    expect(initial.status).toBe("draft");
    expect(fake.calls).toHaveLength(0);
    await service.acceptSquadMatch(world.match.id, sides[last].actor, {
      actingSquadId: sides[last].squad, minPlayers: 2,
    });
    const tokens = fake.calls.flatMap(call => [...call.tokens]);
    expect(tokens.sort()).toEqual(["token-Audience", "token-AcceptanceMember",
      first === "home" ? "token-Host" : "token-AcceptanceOwner"].sort());
    expect(tokens.filter(token => token === "token-Audience")).toHaveLength(1);
    expect(tokens).not.toContain("token-NeutralOrganizer");
    expect(fake.calls.every(call => call.notification.mode === "playing")).toBe(true);
  });

  it("does not announce failed acceptance and does not undo acceptance when delivery fails", async () => {
    const world = await acceptingWorld();
    const send = vi.fn<ApnsSender>().mockRejectedValue(new Error("APNs unavailable"));
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(send);
    const service = createMatchService(harness.db);
    await expect(service.acceptSquadMatch(world.match.id, world.awayOnly.id, { awayMinPlayers: 2 }))
      .rejects.toMatchObject({ code: "forbidden" });
    expect(send).not.toHaveBeenCalled();
    const accepted = await service.acceptSquadMatch(world.match.id, world.awayOwner.id, { awayMinPlayers: 2 });
    expect(accepted.opponentResponse?.status).toBe("accepted");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not re-announce home members after an already-published call gains an organizer", async () => {
    const world = await acceptingWorld(true);
    await harness.db.update(matches).set({
      status: "filling", homeSquadAcceptedAt: new Date(), homeMinPlayers: 2, homeSharesLineup: true,
    }).where(eq(matches.id, world.match.id));
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    await createMatchService(harness.db).acceptSquadMatch(world.match.id, world.awayOwner.id, {
      actingSquadId: world.away.id, minPlayers: 2,
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.tokens).toEqual(["token-AcceptanceMember"]);
  });

  it("refuses a carried-acceptance fixture without announcing it again", async () => {
    const world = await acceptingWorld(true);
    await harness.db.update(matches).set({
      status: "filling", homeSquadAcceptedAt: new Date(), awaySquadAcceptedAt: new Date(),
      homeMinPlayers: 2, awayMinPlayers: 2, homeSharesLineup: true, awaySharesLineup: true,
    }).where(eq(matches.id, world.match.id));
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    await expect(createMatchService(harness.db).acceptSquadMatch(world.match.id, world.awayOwner.id, {
      actingSquadId: world.away.id, minPlayers: 2,
    })).rejects.toMatchObject({ code: "validation_failed" });
    expect(fake.calls).toHaveLength(0);
  });

  it("ignores an absent opponent, incomplete organizer acceptance, and lookup failures", async () => {
    const { match, host } = await seededMatch();
    const fake = sender();
    expect(await notifySquadMatchAccepted(harness.db, fake.send, match.id, host.id)).toEqual({ sent: 0, failed: 0, retired: 0 });
    await harness.reset();
    const world = await acceptingWorld(true);
    await harness.db.update(matches).set({ awaySquadAcceptedAt: new Date() }).where(eq(matches.id, world.match.id));
    expect(await notifySquadMatchAccepted(harness.db, fake.send, world.match.id, world.awayOwner.id)).toEqual({ sent: 0, failed: 0, retired: 0 });
    vi.spyOn(harness.db, "select").mockImplementation(() => { throw new Error("lookup failed"); });
    expect(await notifySquadMatchAccepted(harness.db, fake.send, world.match.id, world.awayOwner.id)).toEqual({ sent: 0, failed: 1, retired: 0 });
    expect(fake.calls).toHaveLength(0);
  });
  async function creationWorld() {
    vi.stubEnv("QSTASH_TOKEN", "");
    const base = await seededMatch();
    const awayOwner = await player("CreationAwayOwner");
    const awayMember = await player("CreationAwayMember");
    const [away] = await harness.db.insert(squads).values({
      name: "Creation Away", normalizedHandle: `creation-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id, visibility: "public",
    }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.update(squads).set({ visibility: "public" }).where(eq(squads.id, base.squad.id));
    await harness.db.insert(squadMembers).values([
      { squadId: away.id, userId: awayOwner.id, role: "owner" },
      { squadId: away.id, userId: awayMember.id, role: "member" },
      { squadId: away.id, userId: base.audience.id, role: "member" },
    ]);
    return { ...base, away, awayOwner, awayMember, input: {
      homeSquadId: base.squad.id, awaySquadId: away.id, venueId: base.venue.id,
      kickoffAt: new Date(Date.now() + 86_400_000).toISOString(), durationMin: 90,
      homeMinPlayers: 2, maxPlayers: 12, teamMode: "none" as const, requiredRoles: [], notes: null,
    } };
  }

  it("announces a committed squad call to home members, including overlap, but not away-only members or creator", async () => {
    const world = await creationWorld();
    const transaction = vi.spyOn(harness.db, "transaction");
    const fake = sender();
    const committed: boolean[] = [];
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(async (tokens, notification) => {
      committed.push(transaction.mock.settledResults[0]?.type === "fulfilled");
      return fake.send(tokens, notification);
    });
    const created = await createMatchService(harness.db).createSquadMatch(world.input, world.host.id);
    expect(created.opponentResponse?.status).toBe("pending");
    expect(committed.every(Boolean)).toBe(true);
    const calls = fake.calls.filter(call => call.notification.title === "New ball called");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      tokens: ["token-Audience"], notification: { slug: created.slug, mode: "playing" },
    });
    expect(calls[0]?.notification.body).toContain("Squad vs Creation Away");
    expect(fake.calls.filter(call => call.notification.title === "Squad match invitation"))
      .toHaveLength(1);
  });

  it("honors the match_calls category switch for home creation traffic", async () => {
    const world = await creationWorld();
    await harness.db.update(profiles).set({ matchCallsNotificationsEnabled: false })
      .where(eq(profiles.userId, world.audience.id));
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    await createMatchService(harness.db).createSquadMatch(world.input, world.host.id);
    expect(fake.calls.filter(call => call.notification.title === "New ball called")).toHaveLength(0);
  });

  it("keeps drafts silent and announces carried-acceptance fixtures to both squads once, excluding creator", async () => {
    const world = await creationWorld();
    const organizer = await player("CreationOrganizer");
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    const input = { ...world.input, asOrganizer: true };
    const draft = await createMatchService(harness.db).createSquadMatch(input, organizer.id);
    expect(draft.status).toBe("draft");
    expect(fake.calls.filter(call => call.notification.title === "New ball called")).toHaveLength(0);
    fake.calls.length = 0;
    const [competition] = await harness.db.insert(competitions).values({
      organizerUserId: organizer.id, name: "Creation Competition", format: "league",
    }).returning();
    const fixture = await createMatchService(harness.db).createSquadMatch(input, organizer.id, {
      competitionId: competition!.id, round: 1,
      homeResponse: { at: new Date(), by: world.host.id },
      awayResponse: { at: new Date(), by: world.awayOwner.id },
    });
    expect(fixture.status).toBe("filling");
    expect(fake.calls).toHaveLength(1);
    expect([...fake.calls[0]!.tokens].sort()).toEqual([
      "token-Host", "token-Audience", "token-CreationAwayOwner", "token-CreationAwayMember",
    ].sort());
    expect(fake.calls[0]?.notification.title).toBe("New ball called");
    expect(fake.calls[0]?.notification).toMatchObject({ slug: fixture.slug, mode: "playing" });
    expect(new Set(fake.calls[0]!.tokens).size).toBe(fake.calls[0]!.tokens.length);
  });

  it.each(["matchCallsNotificationsEnabled", "matchNotificationsEnabled"] as const)("respects %s for away members on carried fixtures", async (preference) => {
    const world = await creationWorld();
    const organizer = await player("FixtureOrganizer");
    await harness.db.update(profiles).set({ [preference]: false }).where(eq(profiles.userId, world.awayMember.id));
    const [competition] = await harness.db.insert(competitions).values({
      organizerUserId: organizer.id, name: "Notification Competition", format: "league",
    }).returning();
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    await createMatchService(harness.db).createSquadMatch({ ...world.input, asOrganizer: true }, organizer.id, {
      competitionId: competition!.id, round: 1,
      homeResponse: { at: new Date(), by: world.host.id },
      awayResponse: { at: new Date(), by: world.awayOwner.id },
    });
    expect(fake.calls).toHaveLength(1);
    expect([...fake.calls[0]!.tokens].sort()).toEqual([
      "token-Host", "token-Audience", "token-CreationAwayOwner",
    ].sort());
  });

  it("does not announce a carried fixture deleted by failed scheduling and preserves it on delivery failure", async () => {
    const world = await creationWorld();
    const organizer = await player("FixtureOrganizer");
    const [competition] = await harness.db.insert(competitions).values({
      organizerUserId: organizer.id, name: "Durable Competition", format: "league",
    }).returning();
    const context = {
      competitionId: competition!.id, round: 1,
      homeResponse: { at: new Date(), by: world.host.id },
      awayResponse: { at: new Date(), by: world.awayOwner.id },
    };
    const input = { ...world.input, asOrganizer: true };
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    const client = vi.spyOn(qstashClient, "qstashClientFromEnv").mockReturnValue({} as NonNullable<ReturnType<typeof qstashClient.qstashClientFromEnv>>);
    vi.spyOn(qstashService, "scheduleMatchReminders").mockRejectedValue(new Error("scheduling failed"));
    await expect(createMatchService(harness.db).createSquadMatch(input, organizer.id, context)).rejects.toThrow("scheduling failed");
    expect(fake.calls).toHaveLength(0);
    expect(await harness.db.select().from(matches).where(eq(matches.competitionId, competition!.id))).toHaveLength(0);
    client.mockReturnValue(null);
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(async () => { throw new Error("APNs failed"); });
    const fixture = await createMatchService(harness.db).createSquadMatch(input, organizer.id, context);
    expect(fixture.status).toBe("filling");
    expect(await harness.db.select().from(matches).where(eq(matches.id, fixture.id))).toHaveLength(1);
  });

  it("does not announce a call deleted by failed scheduling and preserves creation on delivery failure", async () => {
    const world = await creationWorld();
    const fake = sender();
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(fake.send);
    const client = vi.spyOn(qstashClient, "qstashClientFromEnv").mockReturnValue({} as NonNullable<ReturnType<typeof qstashClient.qstashClientFromEnv>>);
    vi.spyOn(qstashService, "scheduleMatchReminders").mockRejectedValue(new Error("scheduling failed"));
    await expect(createMatchService(harness.db).createSquadMatch(world.input, world.host.id)).rejects.toThrow("scheduling failed");
    expect(fake.calls).toHaveLength(0);
    expect(await harness.db.select().from(matches)).toHaveLength(1); // Only the original seed remains.
    client.mockReturnValue(null);
    vi.spyOn(runtime, "bestEffortApnsSender").mockReturnValue(async () => { throw new Error("APNs failed"); });
    const created = await createMatchService(harness.db).createSquadMatch(world.input, world.host.id);
    expect(created.status).toBe("filling");
    expect(await harness.db.select().from(matches).where(eq(matches.id, created.id))).toHaveLength(1);
  });

  it("sends a squad invitation only to away controllers and names the caller", async () => {
    const { host, match } = await seededMatch();
    const awayOwner = await player("Away Owner");
    const awayManager = await player("Away Manager");
    const awayMember = await player("Away Member");
    const [away] = await harness.db.insert(squads).values({
      name: "Away Athletic",
      normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed away squad");
    await harness.db.insert(squadMembers).values([
      { squadId: away.id, userId: awayOwner.id, role: "owner" },
      { squadId: away.id, userId: awayManager.id, role: "manager" },
      { squadId: away.id, userId: awayMember.id, role: "member" },
    ]);
    await harness.db.update(matches).set({ awaySquadId: away.id }).where(eq(matches.id, match.id));
    const fake = sender();

    await notifySquadMatchInvited(harness.db, fake.send, match.id, host.id);

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.tokens).toEqual(expect.arrayContaining(["token-Away Owner", "token-Away Manager"]));
    expect(fake.calls[0]?.tokens).not.toContain("token-Away Member");
    expect(fake.calls[0]?.notification.body)
      .toContain("Squad vs Away Athletic at Phi Chi Field");
  });

  it("does not ask either squad to accept a competition fixture whose entries already accepted", async () => {
    const { host, match } = await seededMatch();
    const awayOwner = await player("Competition Away Owner");
    const [away] = await harness.db.insert(squads).values({
      name: "Competition Away",
      normalizedHandle: `competition-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed competition opponent");
    await harness.db.insert(squadMembers).values({
      squadId: away.id,
      userId: awayOwner.id,
      role: "owner",
    });
    const [competition] = await harness.db.insert(competitions).values({
      organizerUserId: host.id,
      name: "Accepted League",
      format: "league",
    }).returning();
    if (!competition) throw new Error("Failed to seed competition");
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      organizerUserId: host.id,
      competitionId: competition.id,
      competitionRound: 1,
      homeSquadAcceptedAt: new Date(),
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));
    const fake = sender();

    await notifySquadMatchInvited(harness.db, fake.send, match.id, host.id);

    expect(fake.calls).toHaveLength(0);
  });

  it("notifies home controllers of a decline and names the withdrawing squad on cancellation", async () => {
    const { host, audience, squad, match } = await seededMatch();
    const awayOwner = await player("Away Owner");
    const [away] = await harness.db.insert(squads).values({
      name: "Away Athletic",
      normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed away squad");
    await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
      eq(squadMembers.squadId, squad.id),
      eq(squadMembers.userId, audience.id),
    ));
    await harness.db.insert(squadMembers).values({
      squadId: away.id,
      userId: awayOwner.id,
      role: "owner",
    });
    await harness.db.update(matches).set({ awaySquadId: away.id }).where(eq(matches.id, match.id));
    const fake = sender();

    await notifySquadMatchDeclined(harness.db, fake.send, match.id, awayOwner.id);
    await notifyMatchCancelled(harness.db, fake.send, match.id, away.id);

    expect(fake.calls[0]?.tokens).toEqual(expect.arrayContaining(["token-Host", "token-Audience"]));
    expect(fake.calls[0]?.notification.body).toContain("Squad vs Away Athletic was declined");
    expect(fake.calls[1]?.tokens).toEqual(expect.arrayContaining(["token-Host", "token-Audience", "token-Away Owner"]));
    expect(fake.calls[1]?.notification.body)
      .toContain("Away Athletic withdrew from Squad vs Away Athletic");
  });

  it.each([
    { side: "home", mode: "playing" },
    { side: "home", mode: "organizing" },
    { side: "away", mode: "playing" },
    { side: "away", mode: "organizing" },
  ] as const)(
    "delivers one playing copy to a $mode organiser-player on the $side side",
    async ({ side, mode }) => {
      const { host, audience, squad, match } = await seededMatch();
      const awayOwner = await player("Mode Away Owner");
      const [away] = await harness.db.insert(squads).values({
        name: "Mode Away", normalizedHandle: `mode-away-${crypto.randomUUID().slice(0, 8)}`,
        createdBy: awayOwner.id,
      }).returning();
      if (!away) throw new Error("Failed to seed away squad");
      await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
        eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, audience.id),
      ));
      await harness.db.insert(squadMembers).values({
        squadId: away.id, userId: awayOwner.id, role: "owner",
      });
      await harness.db.update(matches).set({
        awaySquadId: away.id, organizerUserId: host.id,
      }).where(eq(matches.id, match.id));
      await harness.db.update(matchPlayers).set({
        squadId: side === "home" ? squad.id : away.id,
      }).where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, host.id)));
      await harness.db.update(profiles).set({ appMode: mode })
        .where(eq(profiles.userId, host.id));
      await harness.db.update(pushTokens).set({ clientBuild: "20" })
        .where(eq(pushTokens.userId, host.id));
      const fake = sender();

      await notifySquadMatchDeclined(harness.db, fake.send, match.id, awayOwner.id);

      expect(fake.calls).toHaveLength(1);
      expect(fake.calls[0]).toMatchObject({
        notification: { mode: "playing" },
      });
      expect(fake.calls[0]?.tokens).toEqual(expect.arrayContaining(["token-Audience", "token-Host"]));
      expect(fake.calls[0]?.tokens.filter((token) => token === "token-Host")).toHaveLength(1);
      expect(await harness.db.select().from(pendingModeNotifications)
        .where(eq(pendingModeNotifications.userId, host.id))).toHaveLength(0);
    },
  );

  it("keeps fixture-only organiser traffic in the organizing category", async () => {
    const { host, audience, squad, match } = await seededMatch();
    const awayOwner = await player("Mode Away Owner");
    const [away] = await harness.db.insert(squads).values({
      name: "Mode Away", normalizedHandle: `mode-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Failed to seed away squad");
    await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, audience.id),
    ));
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: awayOwner.id, role: "owner",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id, organizerUserId: host.id,
    }).where(eq(matches.id, match.id));
    await harness.db.update(matchPlayers).set({ rsvp: "out" })
      .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, host.id)));
    await harness.db.update(pushTokens).set({ clientBuild: "20" })
      .where(eq(pushTokens.userId, host.id));
    const fake = sender();

    await notifySquadMatchDeclined(harness.db, fake.send, match.id, awayOwner.id);

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      tokens: ["token-Audience"], notification: { mode: "playing" },
    });
    expect(await harness.db.select().from(pendingModeNotifications)
      .where(eq(pendingModeNotifications.userId, host.id)))
      .toMatchObject([{ mode: "organizing", matchId: match.id }]);

    await harness.db.update(profiles).set({ appMode: "organizing" })
      .where(eq(profiles.userId, host.id));
    await flushPendingModeNotifications(harness.db, fake.send, host.id, "organizing");
    expect(fake.calls[1]).toMatchObject({
      tokens: ["token-Host"], notification: { mode: "organizing" },
    });
  });

  it("sends lineup finality and revision copy only to the supplied opted-in players", async () => {
    const { host, optedOut, match } = await seededMatch();
    const fake = sender();

    await notifyLineupReleased(harness.db, fake.send, match.id, [host.id, optedOut.id]);
    await notifyLineupReleased(harness.db, fake.send, match.id, [host.id], true);

    expect(fake.calls.map((call) => call.tokens)).toEqual([["token-Host"], ["token-Host"]]);
    expect(fake.calls.map((call) => call.notification.title))
      .toEqual(["Your lineup is final", "Your final lineup changed"]);
  });

  /**
   * CV-137. `generateAutomaticLineupOnLock` never called anything, so this row is the gap
   * closing rather than a regression guard on existing behaviour.
   */
  describe("notifyLineupFinalized", () => {
    it("tells every confirmed, opted-in player once an auto match has a generated lineup", async () => {
      const { host, optedOut, match } = await seededMatch();
      await harness.db.update(matches)
        .set({ teamMode: "auto", lineupGeneratedAt: new Date() })
        .where(eq(matches.id, match.id));
      const fake = sender();

      await notifyLineupFinalized(harness.db, fake.send, match.id);

      expect(fake.calls.map((call) => call.tokens)).toEqual([["token-Host"]]);
      expect(fake.calls[0]?.notification.title).toBe("Your lineup is final");
      // optedOut is confirmed but has notifications disabled and must not appear.
      expect(fake.calls[0]?.tokens).not.toContain("token-Quiet");
    });

    /** The whole point, mutation-checked: a manual match must stay silent even if somehow generated. */
    it("says nothing for a manual-mode match", async () => {
      const { match } = await seededMatch();
      await harness.db.update(matches)
        .set({ teamMode: "none", lineupGeneratedAt: new Date() })
        .where(eq(matches.id, match.id));
      const fake = sender();

      await notifyLineupFinalized(harness.db, fake.send, match.id);

      expect(fake.calls).toHaveLength(0);
    });

    it("says nothing for an auto match that has not generated a lineup yet", async () => {
      const { match } = await seededMatch();
      await harness.db.update(matches)
        .set({ teamMode: "auto", lineupGeneratedAt: null })
        .where(eq(matches.id, match.id));
      const fake = sender();

      await notifyLineupFinalized(harness.db, fake.send, match.id);

      expect(fake.calls).toHaveLength(0);
    });
  });

  it("sends a guest request to the host without pretending the guest has a device", async () => {
    const { match } = await seededMatch();
    const fake = sender();

    await notifyGuestRequest(harness.db, fake.send, match.id, "Ama");

    expect(fake.calls[0]?.tokens).toEqual(["token-Host"]);
    expect(fake.calls[0]?.notification.body).toContain("Ama");
  });

  it("contains a post-commit fact lookup failure instead of reporting the action failed", async () => {
    const brokenDb = {
      select: () => { throw new Error("database unavailable after commit"); },
    } as never;

    await expect(notifyMatchLocked(
      brokenDb,
      sender().send,
      "00000000-0000-4000-8000-000000000001",
    )).resolves.toEqual({ sent: 0, failed: 1, retired: 0 });
  });

  it.each(["home", "away", "ordinary"] as const)("guest request targets only %s controllers, with dual deduplication and opt-out", async (side) => {
    const { host, optedOut, audience, squad, match } = await seededMatch();
    const awayOwner = await player("AwayOwner");
    const dual = await player("Dual");
    const [away] = await harness.db.insert(squads).values({
      name: "Away", normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.update(squadMembers).set({ role: "manager" })
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, audience.id)));
    await harness.db.update(squadMembers).set({ role: "manager" })
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, optedOut.id)));
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: dual.id, role: "manager" },
      { squadId: away.id, userId: dual.id, role: "manager" },
      { squadId: away.id, userId: awayOwner.id, role: "owner" },
      { squadId: away.id, userId: host.id, role: "member" },
      { squadId: away.id, userId: optedOut.id, role: "manager" },
    ]);
    if (side !== "ordinary") await harness.db.update(matches).set({
      awaySquadId: away.id, awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));
    const fake = sender();
    const result = await notifyGuestRequest(harness.db, fake.send, match.id, "Selected guest",
      side === "ordinary" ? null : side === "home" ? squad.id : away.id);
    const expected = side === "ordinary" ? ["token-Host"]
      : side === "home" ? ["token-Audience", "token-Dual", "token-Host"]
      : ["token-AwayOwner", "token-Dual"];
    expect(fake.calls).toHaveLength(1);
    expect([...fake.calls[0]!.tokens].sort()).toEqual(expected.sort());
    expect(new Set(fake.calls[0]!.tokens).size).toBe(fake.calls[0]!.tokens.length);
    expect(result.failed).toBe(0);
    expect(fake.calls[0]!.notification).toMatchObject({
      title: "Guest waiting for approval", slug: match.slug,
    });
    expect(fake.calls[0]!.notification.body).toContain("Selected guest");
  });

  it("a side request's post-commit sender failure leaves its committed pending row intact", async () => {
    const { squad, match } = await seededMatch();
    const [guest] = await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: null, source: "web_guest", rsvp: "in",
      isVerified: false, squadId: squad.id, guestName: "Committed guest",
    }).returning();
    if (!guest) throw new Error("Missing committed guest");
    const broken: ApnsSender = async () => { throw new Error("transport unavailable"); };
    await expect(notifyGuestRequest(harness.db, broken, match.id, "Committed guest", squad.id))
      .resolves.toMatchObject({ failed: 1 });
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, guest.id)))
      .toEqual([guest]);
  });
});
