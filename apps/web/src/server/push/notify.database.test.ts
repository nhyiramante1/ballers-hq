import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, userBlocks,
  users, venues,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { ApnsSender, DeviceResult, PushNotification } from "./apns";
import {
  recordReminderDeliveryEvent,
  noAnswerReminderRecipients,
  reminderNotification,
  reminderRecipients,
  sendReminderPush,
  type RecipientDevice,
} from "./notify";

/** Recipients carry `lastSeenAt` now, so retirement can compare-and-delete. */
const tokensOf = (devices: RecipientDevice[]) => devices.map((device) => device.token);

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
    return { host, squad: squad!, match: match! };
  }

  async function addSquadMember(
    squadId: string,
    name: string,
    options: {
      token?: string;
      notifications?: boolean;
      appMode?: "playing" | "organizing";
    } = {},
  ) {
    const user = await seedUser(name);
    await harness.db.insert(squadMembers).values({ squadId, userId: user.id });
    await harness.db.update(profiles).set({
      matchNotificationsEnabled: options.notifications ?? true,
      appMode: options.appMode ?? "playing",
    }).where(eq(profiles.userId, user.id));
    if (options.token) {
      await harness.db.insert(pushTokens).values({
        userId: user.id, token: options.token, platform: "ios", lastSeenAt: new Date(),
      });
    }
    return user;
  }

  async function addPlayer(
    matchId: string,
    name: string,
    rsvp: "in" | "conditional" | "out" | "waitlist",
    options: { isVerified?: boolean; token?: string; checkedInAt?: Date } = {},
  ) {
    const user = await seedUser(name);
    await harness.db.insert(matchPlayers).values({
      matchId,
      userId: user.id,
      rsvp,
      source: "app",
      isVerified: options.isVerified ?? true,
      checkedInAt: options.checkedInAt,
    });
    if (options.token) {
      await harness.db.insert(pushTokens).values({
        userId: user.id, token: options.token, platform: "ios", lastSeenAt: new Date(),
      });
    }
    return user;
  }

  describe("who gets reached", () => {
    it("nudges only a device-owning squad member who has never answered", async () => {
      const { host, squad, match } = await seedMatch();
      const eligible = await addSquadMember(squad.id, "NoAnswer", { token: "device-no-answer" });
      const answered = await Promise.all([
        addSquadMember(squad.id, "InAnswer", { token: "device-in-answer" }),
        addSquadMember(squad.id, "OutAnswer", { token: "device-out-answer" }),
        addSquadMember(squad.id, "ConditionalAnswer", { token: "device-conditional-answer" }),
        addSquadMember(squad.id, "BenchAnswer", { token: "device-bench-answer" }),
      ]);
      await harness.db.insert(matchPlayers).values([
        { matchId: match.id, userId: answered[0]!.id, rsvp: "in", source: "app" },
        { matchId: match.id, userId: answered[1]!.id, rsvp: "out", source: "app" },
        { matchId: match.id, userId: answered[2]!.id, rsvp: "conditional", source: "app" },
        { matchId: match.id, userId: answered[3]!.id, rsvp: "waitlist", source: "app" },
      ]);
      await addSquadMember(squad.id, "Organising", {
        token: "device-organising", appMode: "organizing",
      });
      await addSquadMember(squad.id, "Quiet", {
        token: "device-quiet-no-answer", notifications: false,
      });
      const suspended = await addSquadMember(squad.id, "Suspended", {
        token: "device-suspended",
      });
      await harness.db.update(profiles).set({ suspendedAt: new Date() })
        .where(eq(profiles.userId, suspended.id));
      const blocked = await addSquadMember(squad.id, "Blocked", { token: "device-blocked" });
      await harness.db.insert(userBlocks).values({ blockerId: blocked.id, blockedUserId: host.id });
      // Even if the host has a device, the match controller is never part of this audience.
      await harness.db.insert(pushTokens).values({
        userId: host.id, token: "device-host", platform: "ios", lastSeenAt: new Date(),
      });

      const devices = await noAnswerReminderRecipients(harness.db, match.id, "filling");

      expect(tokensOf(devices).sort()).toEqual(["device-no-answer", "device-quiet-no-answer"]);
      expect(devices[0]).toMatchObject({ squadName: "Squad", needed: 2 });
      expect(eligible.id).not.toBe(host.id);
    });

    it("keeps accepted home and away squad audiences on their own side", async () => {
      const { host, squad, match } = await seedMatch();
      const [away] = await harness.db.insert(squads).values({
        name: "Away Crew",
        normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
        createdBy: host.id,
      }).returning();
      await addSquadMember(squad.id, "HomeSilent", { token: "device-home-silent" });
      await addSquadMember(away!.id, "AwaySilent", { token: "device-away-silent" });
      await harness.db.update(matches).set({
        awaySquadId: away!.id,
        awaySquadAcceptedAt: new Date(),
        homeMinPlayers: 2,
        awayMinPlayers: 3,
        homeSharesLineup: true,
        awaySharesLineup: true,
        minPlayers: 5,
      }).where(eq(matches.id, match.id));

      const devices = await noAnswerReminderRecipients(harness.db, match.id, "filling");

      expect(devices).toEqual(expect.arrayContaining([
        expect.objectContaining({ token: "device-home-silent", squadName: "Squad", needed: 2 }),
        expect.objectContaining({ token: "device-away-silent", squadName: "Away Crew", needed: 3 }),
      ]));
    });

    it("reaches a confirmed player who registered a device", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "In", "in", { token: "device-in" });

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual(["device-in"]);
    });

    it("leaves preference filtering to the shared delivery gate", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Quiet", "in", { token: "device-quiet" });
      await harness.db.update(profiles)
        .set({ matchNotificationsEnabled: false })
        .where(eq(profiles.userId, player.id));

      expect(tokensOf(await reminderRecipients(harness.db, match.id))).toEqual(["device-quiet"]);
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

    it("sends the check-in nudge only to confirmed players who have not checked in", async () => {
      const { match } = await seedMatch();
      await addPlayer(match.id, "NeedsNudge", "in", { token: "device-needs-nudge" });
      await addPlayer(match.id, "AlreadyThere", "in", {
        token: "device-checked-in", checkedInAt: new Date(),
      });
      await addPlayer(match.id, "Waiting", "waitlist", { token: "device-waitlist" });
      await addPlayer(match.id, "Out", "out", { token: "device-out" });

      expect(tokensOf(await reminderRecipients(harness.db, match.id, "checkin_nudge")))
        .toEqual(["device-needs-nudge"]);
    });
  });

  describe("sending", () => {
    it("passes reminder recipients through the shared preference gate", async () => {
      const { match } = await seedMatch();
      const player = await addPlayer(match.id, "Quiet", "in", { token: "device-quiet" });
      await harness.db.update(profiles).set({ matchCallsNotificationsEnabled: false })
        .where(eq(profiles.userId, player.id));
      const sender = fakeSender(delivered);

      const result = await sendReminderPush(harness.db, {
        matchId: match.id, kind: "reconfirm_2h", status: "locked", sender,
      });

      expect(result.outcome).toBe("zero_recipients");
      expect(sender.calls).toHaveLength(0);
    });

    it("uses below-lock, short, and locked unanswered copy and opens the match", async () => {
      const { squad, match } = await seedMatch();
      await addSquadMember(squad.id, "Silent", { token: "device-silent" });
      const sender = fakeSender(delivered);

      await sendReminderPush(harness.db, {
        matchId: match.id, kind: "no_answer_5h", status: "filling", sender,
      });
      await sendReminderPush(harness.db, {
        matchId: match.id, kind: "no_answer_short_2h", status: "filling", sender,
      });
      await sendReminderPush(harness.db, {
        matchId: match.id, kind: "no_answer_5h", status: "locked", sender,
      });

      expect(sender.calls.map((call) => call.notification)).toEqual([
        expect.objectContaining({
          title: "Squad needs 4 more",
          body: expect.stringContaining("Phi Chi Field"),
          slug: match.slug,
        }),
        expect.objectContaining({ title: "Squad still needs 4 more", slug: match.slug }),
        expect.objectContaining({
          title: expect.stringContaining("Ball is on at Phi Chi Field"),
          body: "You haven't answered yet. In?",
          slug: match.slug,
        }),
      ]);
    });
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
