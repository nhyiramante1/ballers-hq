import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { ApnsSender, DeviceResult, PushNotification } from "./apns";
import {
  recordReminderDeliveryEvent,
  reminderNotification,
  reminderRecipients,
  sendReminderPush,
  type RecipientDevice,
} from "./notify";

/** Recipients carry `lastSeenAt` now, so retirement can compare-and-delete. */
const tokensOf = (devices: RecipientDevice[]) => devices.map((device) => device.token);

describe("state-aware reminder copy", () => {
  const match = {
    slug: "phi-chi",
    venueName: "Phi Chi Field",
    kickoffAt: new Date("2026-08-14T20:00:00.000Z"),
    timezone: "America/Detroit",
  };

  it.each([
    ["filling", "Ball has not locked yet"],
    ["locked", "Kickoff in 20 minutes"],
    ["at_risk", "Ball is still at risk"],
  ] as const)("gives final-20m %s matches honest copy", (state, title) => {
    expect(reminderNotification("final_20m", match, state)?.title).toBe(title);
  });

  it("reserves check-in instructions for a locked match", () => {
    expect(reminderNotification("final_20m", match, "locked")?.body).toContain("Check in");
    expect(reminderNotification("final_20m", match, "filling")?.body).not.toContain("Check in");
    expect(reminderNotification("final_20m", match, "at_risk")?.body).not.toContain("Check in");
  });

  it.each([
    ["filling", "Ball is still filling"],
    ["locked", "Ball is on in 2 hours"],
    ["at_risk", "Ball is at risk"],
  ] as const)("gives two-hour %s matches distinct copy", (state, title) => {
    expect(reminderNotification("reconfirm_2h", match, state)?.title).toBe(title);
  });
});

/**
 * CB-14 part 3, against real SQL and a fake transport.
 *
 * **The transport is injected and the database is real**, which is the right way round: the
 * HTTP/2 call to Apple cannot be exercised from here at all, while *who gets a reminder* and
 * *which tokens survive it* are both SQL and both able to be quietly wrong. `server/qstash/**`
 * is the cautionary case — mocked at the wrong seam, its tests agreed with every mistake for
 * months.
 */
describe("reminder push against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  /** Records what it was asked to send, and answers however the test tells it to. */
  function fakeSender(reply: (token: string) => DeviceResult): ApnsSender & {
    calls: Array<{ tokens: readonly string[]; notification: PushNotification }>;
  } {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender = async (tokens: readonly string[], notification: PushNotification) => {
      calls.push({ tokens, notification });
      return tokens.map(reply);
    };
    return Object.assign(sender, { calls });
  }

  const delivered = (token: string): DeviceResult =>
    ({ token, status: 200, outcome: "delivered" });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seedMatch() {
    const host = await seedUser("Host");
    const [squad] = await harness.db.insert(squads).values({
      name: "Squad",
      normalizedHandle: `squad-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: squad!.id, userId: host.id });
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: `ball-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad!.id,
      hostId: host.id,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 4,
      status: "filling",
    }).returning();
    return { host, match: match! };
  }

  async function addPlayer(
    matchId: string,
    name: string,
    rsvp: "in" | "conditional" | "out" | "waitlist",
    options: { isVerified?: boolean; token?: string } = {},
  ) {
    const user = await seedUser(name);
    await harness.db.insert(matchPlayers).values({
      matchId,
      userId: user.id,
      rsvp,
      source: "app",
      isVerified: options.isVerified ?? true,
    });
    if (options.token) {
      await harness.db.insert(pushTokens).values({
        userId: user.id, token: options.token, platform: "ios", lastSeenAt: new Date(),
      });
    }
    return user;
  }

  describe("who gets reached", () => {
    it("reaches a confirmed player who registered a device", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "In", "in", { token: "device-in" });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual(["device-in"]);
    });

    it("does not reach a player who turned match notifications off", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Quiet", "in", { token: "device-quiet" });
      await harness.db.update(profiles)
        .set({ matchNotificationsEnabled: false })
        .where(eq(profiles.userId, player.id));

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual([]);
    });

    it("reaches a conditional pledge, which counts toward the threshold", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "Maybe", "conditional", { token: "device-conditional" });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual(["device-conditional"]);
    });

    /**
     * The one worth being sure of. A waitlisted player has no place, so telling them their
     * ball is in two hours is a promise the match cannot keep — and `out` said no.
     */
    it.each(["waitlist", "out"] as const)("does not reach a %s player", async (rsvp) => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "Other", rsvp, { token: `device-${rsvp}` });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual([]);
    });

    it("does not reach a guest the host has not approved", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "Pending", "in", { isVerified: false, token: "device-pending" });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual([]);
    });

    /**
     * **The blocker Codex New found with a real-database mutation.** `push_tokens.platform`
     * and the contract both admit `android`, and the first version selected only the token —
     * so an Android registration went to Apple's transport, was refused, and was then
     * *deleted* by the retirement path. The row is left intact for its own transport.
     */
    it("does not send an Android registration to Apple", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Pixel", "in");
      await harness.db.insert(pushTokens).values({
        userId: player.id, token: "android-device-token", platform: "android", lastSeenAt: new Date(),
      });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual([]);
    });

    it("reaches the iOS device of a player who has both", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Both", "in", { token: "ios-device" });
      await harness.db.insert(pushTokens).values({
        userId: player.id, token: "android-device", platform: "android", lastSeenAt: new Date(),
      });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual(["ios-device"]);
    });

    it("reaches every device a player has registered", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Two", "in", { token: "device-phone" });
      await harness.db.insert(pushTokens).values({
        userId: player.id, token: "device-tablet", platform: "ios", lastSeenAt: new Date(),
      });

      expect(tokensOf(await reminderRecipients(harness.db, match.id)).sort())
        .toEqual(["device-phone", "device-tablet"]);
    });
  });

  describe("sending", () => {
    it("sends the two-hour reminder naming the venue and the time", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "In", "in", { token: "device-in" });
      const sender = fakeSender(delivered);

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "reconfirm_2h", status: "locked", sender,
      });

      expect(result).toMatchObject({ sent: 1, failed: 0, retired: 0 });
      expect(sender.calls[0]?.notification.body).toContain("Phi Chi Field");
      // The deep-link target, so a tap lands on the match rather than the home screen.
      expect(sender.calls[0]?.notification.slug).toBe(match.slug);
    });

    /**
     * `attendance_close` is the job that marks people absent. The only copy worth sending
     * would name that outcome to the person it happened to, which is a product decision
     * nobody has made — and the wrong guess tells somebody they were a no-show moments
     * before a vouch corrects it.
     */
    it("sends nothing for attendance_close, which has no decided copy", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "In", "in", { token: "device-in" });
      const sender = fakeSender(delivered);

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "attendance_close", status: "locked", sender,
      });

      expect(result).toMatchObject({ sent: 0 });
      expect(sender.calls).toEqual([]);
      expect(reminderNotification("attendance_close", {
        slug: "s", venueName: "v", kickoffAt: new Date(), timezone: "America/Detroit",
      }, "locked")).toBeNull();
    });

    /**
     * The self-healing half. Nothing else in this system deletes a `push_tokens` row, so a
     * token Apple has declared dead would otherwise fail on every send forever.
     */
    it("retires a token Apple rejects as dead, and keeps the live one", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "Live", "in", { token: "device-live" });
      await addPlayer(match.id, "Dead", "in", { token: "device-dead" });
      const sender = fakeSender((token) =>
        token === "device-dead"
          ? { token, status: 410, reason: "Unregistered", outcome: "retire_token" }
          : delivered(token));

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "final_20m", status: "locked", sender,
      });

      expect(result).toMatchObject({ sent: 1, retired: 1 });
      const remaining = await harness.db.select({ token: pushTokens.token }).from(pushTokens);
      expect(remaining.map((row) => row.token)).toEqual(["device-live"]);
    });

    /**
     * **The second-round blocker: a stale 410 must not delete a live registration.**
     *
     * A device registers again on every app launch, so between reading the recipients and
     * Apple answering, the token being retired can have been refreshed by somebody opening
     * the app. Deleting by token alone removes that live row on the strength of a `410` that
     * was already stale when it arrived, and the person then silently receives nothing until
     * their next launch.
     *
     * The refresh is performed *inside* the sender, which is the only way to place it between
     * the read and the retirement — the same shape Codex New used to find it.
     */
    it("keeps a token refreshed while the send was in flight", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Refresher", "in", { token: "device-refreshed" });
      const sender: ApnsSender = async (tokens) => {
        // The app launches mid-flight and re-registers the same token.
        await harness.db.update(pushTokens)
          .set({ lastSeenAt: new Date(Date.now() + 60_000), userId: player.id })
          .where(eq(pushTokens.token, "device-refreshed"));
        return tokens.map((token) => ({
          token, status: 410, reason: "Unregistered", outcome: "retire_token" as const,
        }));
      };

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "final_20m", status: "locked", sender,
      });

      // Apple said retire; the row is newer than the snapshot, so it stays and the count is
      // honest about what was actually removed.
      const remaining = await harness.db.select({ token: pushTokens.token }).from(pushTokens);
      expect(remaining.map((row) => row.token)).toEqual(["device-refreshed"]);
      expect(result.retired).toBe(0);
    });

    /**
     * A transient failure must leave the row alone. Deleting on a 503 turns Apple having a
     * bad minute into a device that never hears from this product again.
     */
    it("keeps a token that failed transiently", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "Flaky", "in", { token: "device-flaky" });
      const sender = fakeSender((token) =>
        ({ token, status: 503, reason: "ServiceUnavailable", outcome: "failed" }));

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "final_20m", status: "locked", sender,
      });

      expect(result).toMatchObject({
        sent: 0,
        failed: 1,
        retired: 0,
        outcome: "failed",
        failureReasons: [{ status: 503, reason: "ServiceUnavailable", count: 1 }],
      });
      const remaining = await harness.db.select({ token: pushTokens.token }).from(pushTokens);
      expect(remaining.map((row) => row.token)).toEqual(["device-flaky"]);
    });

    it("does not call the transport when nobody has a device", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "NoDevice", "in");
      const sender = fakeSender(delivered);

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "reconfirm_2h", status: "locked", sender,
      });

      expect(result).toMatchObject({ sent: 0, failed: 0, retired: 0 });
      expect(result.outcome).toBe("zero_recipients");
      expect(sender.calls).toEqual([]);
    });

    it("re-checks cancellation after the due claim and remains silent", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "In", "in", { token: "device-in" });
      await harness.db.update(matches)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(matches.id, match.id));
      const sender = fakeSender(delivered);

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "final_20m", status: "locked", sender,
      });

      expect(result).toMatchObject({ outcome: "skipped", skipReason: "cancelled", sent: 0 });
      expect(sender.calls).toEqual([]);
    });

    it("records aggregate failed and zero-recipient outcomes without device tokens", async () => {
      const { match } = await seedMatch();
      await recordReminderDeliveryEvent(harness.db, {
        matchId: match.id,
        kind: "final_20m",
        status: "at_risk",
        confirmed: 8,
        minPlayers: 10,
        scheduledFor: "2026-08-14T19:40:00.000Z",
        result: {
          recipients: 2,
          sent: 0,
          failed: 2,
          retired: 0,
          outcome: "failed",
          failureReasons: [{ status: 503, reason: "ServiceUnavailable", count: 2 }],
        },
      });
      await recordReminderDeliveryEvent(harness.db, {
        matchId: match.id,
        kind: "reconfirm_2h",
        status: "filling",
        confirmed: 6,
        minPlayers: 10,
        result: {
          recipients: 0,
          sent: 0,
          failed: 0,
          retired: 0,
          outcome: "zero_recipients",
          failureReasons: [],
        },
      });

      const rows = await harness.db.select({ payload: events.payload }).from(events)
        .where(eq(events.kind, "notification.reminder.delivery"));
      expect(rows).toHaveLength(2);
      expect(rows[0]?.payload).toMatchObject({
        status: "at_risk",
        outcome: "failed",
        recipients: 2,
        failureReasons: [{ status: 503, reason: "ServiceUnavailable", count: 2 }],
      });
      expect(rows[1]?.payload).toMatchObject({
        status: "filling", outcome: "zero_recipients", recipients: 0,
      });
      expect(JSON.stringify(rows)).not.toContain("device-");
    });
  });
});
