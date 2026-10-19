import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, userBlocks, users, venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ApnsSender, DeviceResult, PushNotification } from "../push/apns";
import { notifyNearTargetProgress, pingSquadMember, remindSquad, squadReminderAvailability } from "./reach";

describe("match reach against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => { await harness?.close(); });

  function sender() {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const send: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token): DeviceResult => ({ token, status: 200, outcome: "delivered" }));
    };
    return { send, calls };
  }

  async function user(name: string) {
    const [row] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.test`,
      emailVerified: false,
    }).returning();
    if (!row) throw new Error("user seed failed");
    await harness.db.insert(profiles).values({ userId: row.id, displayName: name });
    return row;
  }

  async function world(squadMatch = false) {
    const [host, owner, manager, member, outsider, silent, awaySilent] = await Promise.all([
      user("Host"), user("Owner"), user("Manager"), user("Member"), user("Outsider"), user("Silent"),
      user("AwaySilent"),
    ]);
    const [home] = await harness.db.insert(squads).values({
      name: "Jama Black Stars", normalizedHandle: `jama-${crypto.randomUUID().slice(0, 8)}`, createdBy: owner!.id,
    }).returning();
    const [other] = await harness.db.insert(squads).values({
      name: "Other Squad", normalizedHandle: `other-${crypto.randomUUID().slice(0, 8)}`, createdBy: outsider!.id,
    }).returning();
    await harness.db.insert(squadMembers).values([
      { squadId: home!.id, userId: host!.id, role: "member" },
      { squadId: home!.id, userId: owner!.id, role: "owner" },
      { squadId: home!.id, userId: manager!.id, role: "manager" },
      { squadId: home!.id, userId: member!.id, role: "member" },
      { squadId: home!.id, userId: silent!.id, role: "member" },
      { squadId: other!.id, userId: outsider!.id, role: "owner" },
      { squadId: other!.id, userId: awaySilent!.id, role: "member" },
    ]);
    await harness.db.insert(pushTokens).values([
      { userId: silent!.id, token: "silent-ios", platform: "ios", lastSeenAt: new Date() },
      { userId: awaySilent!.id, token: "away-silent-ios", platform: "ios", lastSeenAt: new Date() },
    ]);
    const [venue] = await harness.db.insert(venues).values({
      name: "Riverside", area: "Grand Rapids", lat: 42.9, lng: -85.6,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: `reach-${crypto.randomUUID().slice(0, 8)}`,
      squadId: home!.id,
      hostId: host!.id,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 4 * 60 * 60_000),
      durationMin: 90,
      minPlayers: 4,
      status: "filling",
      ...(squadMatch ? {
        awaySquadId: other!.id,
        awaySquadAcceptedAt: new Date(),
        homeMinPlayers: 4,
        awayMinPlayers: 4,
        homeSharesLineup: false,
        awaySharesLineup: false,
      } : {}),
    }).returning();
    await harness.db.insert(matchPlayers).values({
      matchId: match!.id, userId: host!.id, rsvp: "in", source: "app", isVerified: true,
      squadId: squadMatch ? home!.id : null,
    });
    return {
      host: host!, owner: owner!, manager: manager!, member: member!, outsider: outsider!, silent: silent!,
      awaySilent: awaySilent!, home: home!, other: other!, match: match!,
    };
  }

  it.each(["host", "owner", "manager", "member"] as const)("lets the %s remind the short squad", async (actor) => {
    const seeded = await world();
    const fake = sender();
    const result = await remindSquad(harness.db, fake.send, {
      matchId: seeded.match.id,
      userId: seeded[actor].id,
      squadId: seeded.home.id,
    });
    expect(result.nextAvailableAt.getTime()).toBeGreaterThan(Date.now());
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      tokens: ["silent-ios"],
      notification: { title: expect.stringContaining("needs 3 more"), body: expect.stringContaining("Riverside") },
    });
  });

  it.each(["outsider"] as const)("refuses a %s without side membership", async (actor) => {
    const seeded = await world();
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id,
      userId: seeded[actor].id,
      squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("keeps a squad match reminder on the controller's own side", async () => {
    const seeded = await world(true);
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.outsider.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "forbidden" });
    const fake = sender();
    await remindSquad(harness.db, fake.send, {
      matchId: seeded.match.id, userId: seeded.outsider.id, squadId: seeded.other.id,
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({ tokens: ["away-silent-ios"] });
  });

  it("only sends to unanswered, opted-in, active and unblocked members", async () => {
    const seeded = await world();
    const answered = await Promise.all(["In", "Out", "Conditional", "Waitlist"].map(user));
    const disabled = await user("Disabled");
    const suspended = await user("Suspended");
    const blocked = await user("Blocked");
    const candidates = [...answered, disabled, suspended, blocked];
    await harness.db.insert(squadMembers).values(candidates.map((candidate) => ({
      squadId: seeded.home.id, userId: candidate.id, role: "member" as const,
    })));
    await harness.db.insert(pushTokens).values(candidates.map((candidate) => ({
      userId: candidate.id, token: `${candidate.name.toLowerCase()}-ios`, platform: "ios" as const,
      lastSeenAt: new Date(),
    })));
    await harness.db.insert(matchPlayers).values(answered.map((candidate, index) => ({
      matchId: seeded.match.id,
      userId: candidate.id,
      rsvp: (["in", "out", "conditional", "waitlist"] as const)[index]!,
      source: "app" as const,
      isVerified: true,
    })));
    await harness.db.update(matches).set({ minPlayers: 10 }).where(eq(matches.id, seeded.match.id));
    await harness.db.update(profiles).set({ matchNotificationsEnabled: false })
      .where(eq(profiles.userId, disabled.id));
    await harness.db.update(profiles).set({ suspendedAt: new Date() })
      .where(eq(profiles.userId, suspended.id));
    await harness.db.insert(userBlocks).values({ blockerId: blocked.id, blockedUserId: seeded.host.id });

    const fake = sender();
    await remindSquad(harness.db, fake.send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.tokens).toEqual(["silent-ios"]);
  });

  it("shares a side-specific thirty-minute limit across that side's controllers", async () => {
    const seeded = await world();
    const sentAt = new Date("2026-10-12T16:00:00.000Z");
    await harness.db.insert(events).values({
      kind: "notification.squad_reminder.sent",
      matchId: seeded.match.id,
      userId: seeded.host.id,
      payload: { squadId: seeded.home.id, remaining: 3 },
      createdAt: sentAt,
    });
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.owner.id, squadId: seeded.home.id,
      now: new Date(sentAt.getTime() + 30 * 60_000 - 1),
    })).rejects.toMatchObject({ code: "rate_limited" });
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.manager.id, squadId: seeded.home.id,
      now: new Date(sentAt.getTime() + 30 * 60_000),
    })).resolves.toEqual({ nextAvailableAt: new Date(sentAt.getTime() + 60 * 60_000) });
    const rows = await harness.db.select().from(events).where(and(
      eq(events.matchId, seeded.match.id), eq(events.kind, "notification.squad_reminder.sent"),
    ));
    expect(rows).toHaveLength(2);
  });

  it("does not let one side's cooldown block the other side", async () => {
    const seeded = await world(true);
    const sentAt = new Date("2026-10-12T16:00:00.000Z");
    await harness.db.insert(events).values({
      kind: "notification.squad_reminder.sent",
      matchId: seeded.match.id,
      userId: seeded.host.id,
      payload: { squadId: seeded.home.id, remaining: 3 },
      createdAt: sentAt,
    });
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id,
      userId: seeded.outsider.id,
      squadId: seeded.other.id,
      now: new Date(sentAt.getTime() + 1),
    })).resolves.toEqual({ nextAvailableAt: new Date(sentAt.getTime() + 30 * 60_000 + 1) });
  });

  it("returns unavailable instead of throwing when the viewer's side is suspended", async () => {
    const seeded = await world(true);
    await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, seeded.other.id));

    await expect(squadReminderAvailability(harness.db, {
      matchId: seeded.match.id,
      userId: seeded.outsider.id,
      preferredSquadId: seeded.other.id,
    })).resolves.toEqual({ canRemind: false, canPingMember: false, squadId: null, nextAvailableAt: null });
  });

  it("lets organisers ping one unanswered member twice an hour on a shared per-player clock", async () => {
    const seeded = await world();
    const sentAt = new Date("2026-10-12T16:00:00.000Z");
    const fake = sender();
    await expect(pingSquadMember(harness.db, fake.send, {
      matchId: seeded.match.id,
      userId: seeded.host.id,
      squadId: seeded.home.id,
      targetUserId: seeded.silent.id,
      now: sentAt,
    })).resolves.toEqual({ nextAvailableAt: new Date(sentAt.getTime() + 30 * 60_000) });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({
      tokens: ["silent-ios"],
      notification: { title: expect.stringContaining("Host is asking") },
    });
    await expect(pingSquadMember(harness.db, fake.send, {
      matchId: seeded.match.id,
      userId: seeded.owner.id,
      squadId: seeded.home.id,
      targetUserId: seeded.member.id,
      now: sentAt,
    })).resolves.toEqual({ nextAvailableAt: new Date(sentAt.getTime() + 30 * 60_000) });

    await expect(pingSquadMember(harness.db, fake.send, {
      matchId: seeded.match.id,
      userId: seeded.owner.id,
      squadId: seeded.home.id,
      targetUserId: seeded.silent.id,
      now: new Date(sentAt.getTime() + 30 * 60_000 - 1),
    })).rejects.toMatchObject({ code: "rate_limited" });
    await expect(pingSquadMember(harness.db, fake.send, {
      matchId: seeded.match.id,
      userId: seeded.manager.id,
      squadId: seeded.home.id,
      targetUserId: seeded.silent.id,
      now: new Date(sentAt.getTime() + 30 * 60_000),
    })).resolves.toEqual({ nextAvailableAt: new Date(sentAt.getTime() + 60 * 60_000) });
  });

  it("refuses a targeted ping for a member who answered, is blocked, or is outside the side", async () => {
    const seeded = await world();
    await harness.db.insert(matchPlayers).values({
      matchId: seeded.match.id, userId: seeded.member.id, rsvp: "out", source: "app", isVerified: true,
    });
    await expect(pingSquadMember(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
      targetUserId: seeded.member.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
    await harness.db.insert(userBlocks).values({ blockerId: seeded.silent.id, blockedUserId: seeded.host.id });
    await expect(pingSquadMember(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
      targetUserId: seeded.silent.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(pingSquadMember(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
      targetUserId: seeded.outsider.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(pingSquadMember(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.outsider.id, squadId: seeded.home.id,
      targetUserId: seeded.silent.id,
    })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses reminders unless the match is currently filling", async () => {
    const seeded = await world();
    await harness.db.update(matches).set({ cancelledAt: new Date() }).where(eq(matches.id, seeded.match.id));
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "rsvp_closed" });

    await harness.db.update(matches).set({ cancelledAt: null, status: "draft" })
      .where(eq(matches.id, seeded.match.id));
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it.each(["full", "locked", "near-kickoff", "live"] as const)("keeps manual reach available when %s, with the shared side cooldown", async (phase) => {
    const seeded = await world();
    for (const name of ["Two", "Three", "Four"]) {
      const player = await user(name);
      await harness.db.insert(matchPlayers).values({
        matchId: seeded.match.id, userId: player.id, rsvp: "in", source: "app", isVerified: true,
      });
    }
    if (phase === "locked") await harness.db.update(matches).set({ lockedAt: new Date() }).where(eq(matches.id, seeded.match.id));
    if (phase === "near-kickoff" || phase === "live") await harness.db.update(matches).set({ kickoffAt: new Date(Date.now() + (phase === "live" ? -1 : 19) * 60_000) }).where(eq(matches.id, seeded.match.id));
    expect((await squadReminderAvailability(harness.db, { matchId: seeded.match.id, userId: seeded.member.id })).canRemind).toBe(true);
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.member.id, squadId: seeded.home.id,
    })).resolves.toHaveProperty("nextAvailableAt");
    await expect(remindSquad(harness.db, sender().send, { matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id }))
      .rejects.toMatchObject({ code: "rate_limited" });
  });

  it("announces two-to-go and one-to-go once each", async () => {
    const seeded = await world();
    const fake = sender();
    const second = await user("Second");
    await harness.db.insert(matchPlayers).values({
      matchId: seeded.match.id, userId: second.id, rsvp: "in", source: "app", isVerified: true,
    });
    await expect(notifyNearTargetProgress(harness.db, fake.send, {
      matchId: seeded.match.id, userId: second.id,
    })).resolves.toBe(true);
    await expect(notifyNearTargetProgress(harness.db, fake.send, {
      matchId: seeded.match.id, userId: second.id,
    })).resolves.toBe(false);
    const third = await user("Third");
    await harness.db.insert(matchPlayers).values({
      matchId: seeded.match.id, userId: third.id, rsvp: "conditional", source: "app", isVerified: true,
    });
    await expect(notifyNearTargetProgress(harness.db, fake.send, {
      matchId: seeded.match.id, userId: third.id,
    })).resolves.toBe(true);
    expect(fake.calls.map((call) => call.notification.title)).toEqual([
      "Jama Black Stars: 2 in, 2 to go",
      "Jama Black Stars: 3 in, 1 to go",
    ]);
    const rows = await harness.db.select().from(events).where(and(
      eq(events.matchId, seeded.match.id), eq(events.kind, "notification.filling_progress.sent"),
    ));
    expect(rows).toHaveLength(2);
  });
});
