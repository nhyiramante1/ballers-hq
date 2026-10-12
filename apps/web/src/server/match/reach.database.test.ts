import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, users, venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ApnsSender, DeviceResult, PushNotification } from "../push/apns";
import { notifyNearTargetProgress, remindSquad } from "./reach";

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

  async function world() {
    const [host, owner, manager, member, outsider, silent] = await Promise.all([
      user("Host"), user("Owner"), user("Manager"), user("Member"), user("Outsider"), user("Silent"),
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
    ]);
    await harness.db.insert(pushTokens).values({
      userId: silent!.id, token: "silent-ios", platform: "ios", lastSeenAt: new Date(),
    });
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
    }).returning();
    await harness.db.insert(matchPlayers).values({
      matchId: match!.id, userId: host!.id, rsvp: "in", source: "app", isVerified: true,
    });
    return { host: host!, owner: owner!, manager: manager!, member: member!, outsider: outsider!, silent: silent!, home: home!, match: match! };
  }

  it.each(["host", "owner", "manager"] as const)("lets the %s remind the short squad", async (actor) => {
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

  it.each(["member", "outsider"] as const)("refuses a %s without side authority", async (actor) => {
    const seeded = await world();
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id,
      userId: seeded[actor].id,
      squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("enforces the one-hour limit from a durable event", async () => {
    const seeded = await world();
    await remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    });
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.owner.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "rate_limited" });
    const rows = await harness.db.select().from(events).where(and(
      eq(events.matchId, seeded.match.id), eq(events.kind, "notification.squad_reminder.sent"),
    ));
    expect(rows).toHaveLength(1);
  });

  it("refuses when the squad is full, the match locked, or kickoff is inside twenty minutes", async () => {
    const seeded = await world();
    for (const name of ["Two", "Three", "Four"]) {
      const player = await user(name);
      await harness.db.insert(matchPlayers).values({
        matchId: seeded.match.id, userId: player.id, rsvp: "in", source: "app", isVerified: true,
      });
    }
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
    await harness.db.update(matches).set({ lockedAt: new Date() }).where(eq(matches.id, seeded.match.id));
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "rsvp_closed" });
    await harness.db.update(matches).set({ lockedAt: null, kickoffAt: new Date(Date.now() + 19 * 60_000) })
      .where(eq(matches.id, seeded.match.id));
    await expect(remindSquad(harness.db, sender().send, {
      matchId: seeded.match.id, userId: seeded.host.id, squadId: seeded.home.id,
    })).rejects.toMatchObject({ code: "rsvp_closed" });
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
