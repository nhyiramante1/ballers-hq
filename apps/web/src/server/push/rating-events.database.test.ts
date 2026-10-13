import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events,
  matchMvpAwards,
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  ratingHistory,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ApnsSender, PushNotification } from "./apns";
import { notifyRatingsRevealed } from "./rating-events";

describe("rating reveal notifications against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());

  async function user(name: string, enabled = true) {
    const [row] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!row) throw new Error("Failed to seed user");
    await harness.db.insert(profiles).values({
      userId: row.id,
      displayName: name,
      matchNotificationsEnabled: enabled,
    });
    await harness.db.insert(pushTokens).values({
      userId: row.id,
      token: `token-${name}`,
      platform: "ios",
    });
    return row;
  }

  it("notifies only threshold-qualified, opted-in players without leaking the result", async () => {
    const host = await user("Host");
    const qualified = await user("Qualified");
    const belowThreshold = await user("Below");
    const optedOut = await user("Quiet", false);
    const [squad] = await harness.db.insert(squads).values({
      name: "Ratings FC",
      normalizedHandle: `ratings-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Field",
      area: "Campus",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    if (!squad || !venue) throw new Error("Failed to seed match dependencies");
    const [match] = await harness.db.insert(matches).values({
      slug: `ball-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date("2026-09-01T20:00:00.000Z"),
      durationMin: 90,
      minPlayers: 2,
      status: "settled",
      ratingsRevealedAt: new Date("2026-09-03T00:00:00.000Z"),
    }).returning();
    if (!match) throw new Error("Failed to seed match");
    await harness.db.insert(ratingHistory).values([
      { userId: qualified.id, matchId: match.id, before: 80, after: 82, matchScore: 84, raterCount: 3 },
      { userId: belowThreshold.id, matchId: match.id, before: 80, after: 80, matchScore: 75, raterCount: 2 },
      { userId: optedOut.id, matchId: match.id, before: 80, after: 81, matchScore: 82, raterCount: 4 },
    ]);
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };

    await expect(notifyRatingsRevealed(harness.db, sender, match.id)).resolves.toEqual({
      eligiblePlayers: 2,
      configured: true,
      sent: 1,
      failed: 0,
      retired: 0,
    });
    expect(calls).toEqual([{
      tokens: ["token-Qualified"],
      notification: {
        title: "Your ratings are ready",
        body: "Your match ratings are now available. Tap to see your result.",
        slug: match.slug,
        mode: "playing",
      },
    }]);
    const lockScreenCopy = `${calls[0]?.notification.title} ${calls[0]?.notification.body}`;
    expect(lockScreenCopy).not.toContain("82");
    expect(lockScreenCopy).not.toContain("Qualified");
    expect(lockScreenCopy).not.toContain("Below");

    const [delivery] = await harness.db.select().from(events).where(and(
      eq(events.matchId, match.id),
      eq(events.kind, "notification.ratings_revealed.delivery"),
    ));
    expect(delivery?.payload).toEqual({
      eligiblePlayers: 2,
      configured: true,
      sent: 1,
      failed: 0,
      retired: 0,
    });
  });

  it("announces a materialized MVP to attended players in the shared reveal moment", async () => {
    const host = await user("MvpHost");
    const winner = await user("MvpWinner");
    const teammate = await user("MvpTeammate");
    const absent = await user("MvpAbsent");
    const [squad] = await harness.db.insert(squads).values({
      name: "MVP FC",
      normalizedHandle: `mvp-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "MVP Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!squad || !venue) throw new Error("Failed to seed MVP match dependencies");
    const [match] = await harness.db.insert(matches).values({
      slug: `mvp-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date("2026-09-01T20:00:00.000Z"),
      durationMin: 90,
      minPlayers: 2,
      status: "settled",
      ratingsRevealedAt: new Date("2026-09-03T00:00:00.000Z"),
    }).returning();
    if (!match) throw new Error("Failed to seed MVP match");
    const players = await harness.db.insert(matchPlayers).values([
      { matchId: match.id, userId: winner.id, rsvp: "in", checkedInAt: match.kickoffAt },
      { matchId: match.id, userId: teammate.id, rsvp: "in", attendance: "present" },
      { matchId: match.id, userId: absent.id, rsvp: "in" },
    ]).returning();
    const winnerPlayer = players.find((player) => player.userId === winner.id);
    if (!winnerPlayer) throw new Error("Failed to seed MVP winner");
    await harness.db.insert(matchMvpAwards).values({
      matchId: match.id,
      candidateMatchPlayerId: winnerPlayer.id,
      voteCount: 3,
      awardedAt: match.ratingsRevealedAt!,
    });
    await harness.db.insert(ratingHistory).values({
      userId: winner.id,
      matchId: match.id,
      before: 80,
      after: 82,
      matchScore: 84,
      raterCount: 3,
    });
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };

    await expect(notifyRatingsRevealed(harness.db, sender, match.id)).resolves.toEqual({
      eligiblePlayers: 2,
      configured: true,
      sent: 2,
      failed: 0,
      retired: 0,
    });
    expect(calls).toEqual([
      {
        tokens: ["token-MvpWinner"],
        notification: {
          title: "Your ratings and MVP are ready",
          body: "Your match ratings and MVP result are now available. Tap to see the match.",
          slug: match.slug,
          mode: "playing",
        },
      },
      {
        tokens: ["token-MvpTeammate"],
        notification: {
          title: "Match MVP is ready",
          body: "The match MVP result is now available. Tap to see the match.",
          slug: match.slug,
          mode: "playing",
        },
      },
    ]);
    const lockScreenCopy = calls.map(({ notification }) =>
      `${notification.title} ${notification.body}`).join(" ");
    expect(lockScreenCopy).not.toContain("MvpWinner");
    expect(lockScreenCopy).not.toContain("3");
  });
});
