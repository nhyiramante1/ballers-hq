import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { profiles, users, webPushSubscriptions } from "@campus-ball/db";
import type { WebPushSubscriptionInput } from "@campus-ball/shared/contract";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createECDH } from "node:crypto";

import {
  deleteExpiredWebPushSubscriptions,
  deleteWebPushSubscription,
  registerWebPushSubscription,
  webPushPublicConfig,
} from "./web-subscriptions";

const NOW = new Date("2026-10-13T00:00:00.000Z");
const LATER = new Date("2026-10-13T00:05:00.000Z");
function p256PublicKey(): string {
  const key = createECDH("prime256v1");
  key.generateKeys();
  return key.getPublicKey().toString("base64url");
}

const PUBLIC_KEY = p256PublicKey();
const P256DH = p256PublicKey();
const AUTH = Buffer.alloc(16, 3).toString("base64url");
const CONFIG = webPushPublicConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: PUBLIC_KEY });

function subscription(endpoint: string, overrides: Partial<WebPushSubscriptionInput> = {}): WebPushSubscriptionInput {
  return {
    endpoint,
    keys: { p256dh: P256DH, auth: AUTH },
    expirationTime: NOW.getTime() + 24 * 60 * 60_000,
    vapidKeyId: CONFIG.keyId,
    ...overrides,
  };
}

describe("web push subscriptions against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  it("keeps several browsers for one account without returning credentials", async () => {
    const user = await seedUser("Ada");
    const first = await registerWebPushSubscription(harness.db, {
      userId: user.id,
      input: subscription("https://fcm.googleapis.com/fcm/send/one"),
      userAgent: "Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36",
      now: NOW,
      config: CONFIG,
    });
    await registerWebPushSubscription(harness.db, {
      userId: user.id,
      input: subscription("https://web.push.apple.com/QPUSH/two", { expirationTime: null }),
      userAgent: "Mozilla/5.0 Version/26.0 Mobile Safari/604.1",
      now: NOW,
      config: CONFIG,
    });

    const rows = await harness.db.select().from(webPushSubscriptions)
      .where(eq(webPushSubscriptions.userId, user.id));
    expect(rows).toHaveLength(2);
    expect(rows.map(({ userAgentFamily }) => userAgentFamily).sort()).toEqual(["chrome", "safari"]);
    expect(first).toEqual({
      vapidKeyId: CONFIG.keyId,
      expirationTime: new Date(NOW.getTime() + 24 * 60 * 60_000).toISOString(),
      lastSeenAt: NOW.toISOString(),
    });
    expect(first).not.toHaveProperty("endpoint");
    expect(first).not.toHaveProperty("keys");
  });

  it("uses startup registration as an idempotent refresh", async () => {
    const user = await seedUser("Ada");
    const endpoint = "https://fcm.googleapis.com/fcm/send/refresh";
    await registerWebPushSubscription(harness.db, {
      userId: user.id, input: subscription(endpoint), userAgent: null, now: NOW, config: CONFIG,
    });
    const refreshedP256dh = p256PublicKey();
    await registerWebPushSubscription(harness.db, {
      userId: user.id,
      input: subscription(endpoint, { keys: { p256dh: refreshedP256dh, auth: AUTH } }),
      userAgent: "Mozilla/5.0 Firefox/143.0",
      now: LATER,
      config: CONFIG,
    });

    const rows = await harness.db.select().from(webPushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: user.id,
      p256dh: refreshedP256dh,
      lastSeenAt: LATER,
      userAgentFamily: "firefox",
    });
  });

  it("reassigns a reused browser endpoint to the current authenticated account", async () => {
    const alice = await seedUser("Alice");
    const bob = await seedUser("Bob");
    const endpoint = "https://updates.push.services.mozilla.com/wpush/v2/account-switch";
    await registerWebPushSubscription(harness.db, {
      userId: alice.id, input: subscription(endpoint), userAgent: null, now: NOW, config: CONFIG,
    });
    await registerWebPushSubscription(harness.db, {
      userId: bob.id, input: subscription(endpoint), userAgent: null, now: LATER, config: CONFIG,
    });

    const rows = await harness.db.select().from(webPushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.userId).toBe(bob.id);
  });

  it.each([
    ["wrong VAPID key", subscription("https://fcm.googleapis.com/fcm/send/wrong-key", {
      vapidKeyId: "retired-key",
    })],
    ["expired subscription", subscription("https://fcm.googleapis.com/fcm/send/expired-input", {
      expirationTime: NOW.getTime(),
    })],
    ["invalid p256dh", subscription("https://fcm.googleapis.com/fcm/send/invalid-p256dh", {
      keys: {
        p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString("base64url"),
        auth: AUTH,
      },
    })],
    ["invalid auth", subscription("https://fcm.googleapis.com/fcm/send/invalid-auth", {
      keys: { p256dh: P256DH, auth: Buffer.alloc(15, 3).toString("base64url") },
    })],
  ] as const)("stores nothing for a %s", async (_label, input) => {
    const user = await seedUser("Ada");
    await expect(registerWebPushSubscription(harness.db, {
      userId: user.id, input, userAgent: null, now: NOW, config: CONFIG,
    })).rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(webPushSubscriptions)).toHaveLength(0);
  });

  it("deletes only an endpoint owned by the authenticated account", async () => {
    const alice = await seedUser("Alice");
    const bob = await seedUser("Bob");
    const endpoint = "https://fcm.googleapis.com/fcm/send/remove";
    await registerWebPushSubscription(harness.db, {
      userId: bob.id, input: subscription(endpoint), userAgent: null, now: NOW, config: CONFIG,
    });

    await expect(deleteWebPushSubscription(harness.db, { userId: alice.id, endpoint }))
      .resolves.toEqual({ removed: false });
    await expect(deleteWebPushSubscription(harness.db, { userId: bob.id, endpoint }))
      .resolves.toEqual({ removed: true });
    expect(await harness.db.select().from(webPushSubscriptions)).toHaveLength(0);
  });

  it("removes expired rows in a bounded batch and preserves current rows", async () => {
    const user = await seedUser("Ada");
    await harness.db.insert(webPushSubscriptions).values([
      {
        userId: user.id,
        endpoint: "https://fcm.googleapis.com/fcm/send/expired-one",
        p256dh: P256DH,
        auth: AUTH,
        expirationTime: new Date(NOW.getTime() - 60_000),
        vapidKeyId: CONFIG.keyId,
      },
      {
        userId: user.id,
        endpoint: "https://fcm.googleapis.com/fcm/send/expired-two",
        p256dh: P256DH,
        auth: AUTH,
        expirationTime: NOW,
        vapidKeyId: CONFIG.keyId,
      },
      {
        userId: user.id,
        endpoint: "https://fcm.googleapis.com/fcm/send/current",
        p256dh: P256DH,
        auth: AUTH,
        expirationTime: new Date(NOW.getTime() + 60_000),
        vapidKeyId: CONFIG.keyId,
      },
    ]);

    await expect(deleteExpiredWebPushSubscriptions(harness.db, NOW, 1)).resolves.toBe(1);
    expect(await harness.db.select().from(webPushSubscriptions)).toHaveLength(2);
    await expect(deleteExpiredWebPushSubscriptions(harness.db, NOW)).resolves.toBe(1);
    const rows = await harness.db.select().from(webPushSubscriptions);
    expect(rows.map(({ endpoint }) => endpoint)).toEqual([
      "https://fcm.googleapis.com/fcm/send/current",
    ]);
  });

  it("cascades rows when a user is physically removed", async () => {
    const user = await seedUser("Ada");
    await registerWebPushSubscription(harness.db, {
      userId: user.id,
      input: subscription("https://fcm.googleapis.com/fcm/send/cascade"),
      userAgent: null,
      now: NOW,
      config: CONFIG,
    });

    await harness.db.delete(users).where(eq(users.id, user.id));
    expect(await harness.db.select().from(webPushSubscriptions)).toHaveLength(0);
  });
});
