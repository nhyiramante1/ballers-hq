import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ApnsSender, PushNotification } from "./apns";
import {
  notifyGuestRequest,
  notifyHostTransferred,
  notifyLineupReleased,
  notifyMatchCancelled,
  notifyMatchCreated,
  notifyMatchLocked,
} from "./match-events";

describe("transactional match notifications against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());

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
    return { host, optedOut, audience, match };
  }

  it("sends lock and cancellation only to opted-in confirmed accounts", async () => {
    const { match } = await seededMatch();
    const fake = sender();

    await notifyMatchLocked(harness.db, fake.send, match.id);
    await notifyMatchCancelled(harness.db, fake.send, match.id);

    expect(fake.calls).toHaveLength(2);
    expect(fake.calls.map((call) => call.tokens)).toEqual([["token-Host"], ["token-Host"]]);
    expect(fake.calls[0]?.notification).toMatchObject({ title: "Match is on", slug: match.slug });
    expect(fake.calls[1]?.notification.title).toBe("Ball called off");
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

  it("sends lineup release and update copy only to the supplied opted-in players", async () => {
    const { host, optedOut, match } = await seededMatch();
    const fake = sender();

    await notifyLineupReleased(harness.db, fake.send, match.id, [host.id, optedOut.id]);
    await notifyLineupReleased(harness.db, fake.send, match.id, [host.id], true);

    expect(fake.calls.map((call) => call.tokens)).toEqual([["token-Host"], ["token-Host"]]);
    expect(fake.calls.map((call) => call.notification.title))
      .toEqual(["Lineup is ready", "Your lineup changed"]);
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
});
