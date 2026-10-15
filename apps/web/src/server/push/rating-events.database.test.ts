import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts, events, matchMvpAwards, matchPlayers, matches, profiles, pushTokens, ratingHistory,
  squadMembers, squads, userBlocks, users, venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createMatchService } from "../match/service";
import type { ApnsSender, PushNotification } from "./apns";
import { notifyRatingsRevealed } from "./rating-events";

describe("rating reveal notifications against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());

  async function user(name: string, options: { enabled?: boolean; suspended?: boolean } = {}) {
    const [row] = await harness.db.insert(users).values({
      id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com`, emailVerified: false,
    }).returning();
    if (!row) throw new Error("Failed to seed user");
    await harness.db.insert(profiles).values({
      userId: row.id,
      displayName: name,
      matchNotificationsEnabled: options.enabled ?? true,
      suspendedAt: options.suspended ? new Date("2026-10-01T00:00:00Z") : null,
    });
    await harness.db.insert(pushTokens).values({
      userId: row.id, token: `token-${name}`, platform: "ios",
    });
    return row;
  }

  async function seed(options: { score?: boolean; blockedMvp?: boolean } = {}) {
    const [host, mvp, played, homeMember, awayMember, optedOut, suspended] = await Promise.all([
      user("Host"), user("Maya Brooks"), user("Played"), user("Home Member"),
      user("Away Member"), user("Quiet", { enabled: false }),
      user("Suspended", { suspended: true }),
    ]);
    const [home, away] = await harness.db.insert(squads).values([
      { name: "Jama Black Stars", normalizedHandle: `jama-${crypto.randomUUID().slice(0, 8)}`, createdBy: host.id },
      { name: "Unatletico Madrid", normalizedHandle: `unatletico-${crypto.randomUUID().slice(0, 8)}`, createdBy: awayMember.id },
    ]).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!home || !away || !venue) throw new Error("Failed to seed match dependencies");
    await harness.db.insert(squadMembers).values([
      { squadId: home.id, userId: mvp.id },
      { squadId: home.id, userId: played.id },
      { squadId: home.id, userId: homeMember.id },
      { squadId: home.id, userId: optedOut.id },
      { squadId: home.id, userId: suspended.id },
      { squadId: away.id, userId: awayMember.id },
    ]);
    const scored = options.score ?? true;
    const [match] = await harness.db.insert(matches).values({
      slug: `ball-${crypto.randomUUID().slice(0, 8)}`,
      squadId: home.id,
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date("2026-09-01T18:00:00Z"),
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date("2026-09-01T20:00:00Z"),
      durationMin: 90,
      minPlayers: 2,
      status: "settled",
      ratingsRevealedAt: new Date("2026-09-03T00:00:00Z"),
      ...(scored ? {
        resultRevision: 1,
        resultOutcome: "home_win" as const,
        resultHomeScore: 5,
        resultAwayScore: 1,
        resultReportedAt: new Date("2026-09-02T00:00:00Z"),
        resultChallengeClosesAt: new Date("2026-09-02T12:00:00Z"),
      } : {}),
    }).returning();
    if (!match) throw new Error("Failed to seed match");
    await harness.db.insert(matchPlayers).values([
      { matchId: match.id, squadId: home.id, userId: mvp.id, rsvp: "in", attendance: "present" },
      { matchId: match.id, squadId: home.id, userId: played.id, rsvp: "in", attendance: "present" },
    ]);
    await harness.db.insert(ratingHistory).values([
      { userId: mvp.id, matchId: match.id, before: 80, after: 86, matchScore: 86, raterCount: 3 },
      { userId: played.id, matchId: match.id, before: 80, after: 80, matchScore: 75, raterCount: 2 },
    ]);
    if (options.blockedMvp) {
      await harness.db.insert(userBlocks).values({ blockerId: played.id, blockedUserId: mvp.id });
    }
    return { match, mvp, played, homeMember, awayMember, optedOut, suspended };
  }

  function recordingSender() {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };
    return { calls, sender };
  }

  it("sends the personal reveal once and the scored MVP result to both squads", async () => {
    const f = await seed();
    const { calls, sender } = recordingSender();

    await expect(notifyRatingsRevealed(harness.db, sender, f.match.id)).resolves.toEqual({
      eligiblePlayers: 1, configured: true, sent: 1, failed: 0, retired: 0,
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      tokens: ["token-Maya Brooks"],
      notification: {
        title: "Your ratings are ready",
        body: "Your match ratings are now available. Tap to see your result.",
        slug: f.match.slug,
        mode: "playing",
      },
    });
    expect(new Set(calls[1]?.tokens)).toEqual(new Set([
      "token-Played", "token-Home Member", "token-Away Member",
    ]));
    expect(calls[1]?.notification).toEqual({
      title: "Jama Black Stars 5-1 Unatletico Madrid",
      body: "Maya Brooks is MVP with an 86. See the match card.",
      slug: f.match.slug,
      mode: "playing",
    });
    expect(calls.flatMap((call) => call.tokens)).not.toContain("token-Quiet");
    expect(calls.flatMap((call) => call.tokens)).not.toContain("token-Suspended");

    const service = createMatchService(harness.db);
    await expect(service.getBySlug(f.match.slug, f.homeMember.id)).resolves.toMatchObject({ id: f.match.id });
    await expect(service.getBySlug(f.match.slug, f.awayMember.id)).resolves.toMatchObject({ id: f.match.id });
  });

  it("claims the squad delivery once across a retried notification call", async () => {
    const f = await seed();
    const { calls, sender } = recordingSender();

    await notifyRatingsRevealed(harness.db, sender, f.match.id);
    await notifyRatingsRevealed(harness.db, sender, f.match.id);

    expect(calls.filter((call) => call.notification.title ===
      "Jama Black Stars 5-1 Unatletico Madrid")).toHaveLength(1);
    const resultEvents = await harness.db.select().from(events).where(and(
      eq(events.matchId, f.match.id), eq(events.kind, "notification.results_out.delivery"),
    ));
    expect(resultEvents).toHaveLength(1);
    expect(resultEvents[0]?.payload).toEqual({
      status: "complete", recipients: 4, sent: 3, failed: 0, retired: 0,
    });
  });

  it("keeps the score but suppresses a blocked MVP from the copy", async () => {
    const blocked = await seed({ blockedMvp: true });
    const { calls, sender } = recordingSender();

    await notifyRatingsRevealed(harness.db, sender, blocked.match.id);

    expect(calls[1]?.notification).toMatchObject({
      title: "Jama Black Stars 5-1 Unatletico Madrid",
      body: "See how it went.",
      slug: blocked.match.slug,
    });
  });

  it("notifies both squads with fallback copy when no rating qualifies and no score exists", async () => {
    const noResult = await seed({ score: false });
    await harness.db.delete(ratingHistory).where(eq(ratingHistory.matchId, noResult.match.id));
    const { calls, sender } = recordingSender();

    await expect(notifyRatingsRevealed(harness.db, sender, noResult.match.id)).resolves.toMatchObject({
      eligiblePlayers: 0,
      sent: 0,
    });

    expect(calls).toHaveLength(1);
    expect(new Set(calls[0]?.tokens)).toEqual(new Set([
      "token-Maya Brooks", "token-Played", "token-Home Member", "token-Away Member",
    ]));
    expect(calls[0]?.notification).toMatchObject({
      title: "Results are in", body: "See how it went.", slug: noResult.match.slug,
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
          body: "Not enough teammates rated you this time. The match MVP result is now available.",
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

  it("explains insufficient ratings personally, including zero, but respects Results opt-out", async () => {
    const f = await seed();
    await harness.db.insert(accounts).values([f.mvp, f.played].map((u) => ({
      id: crypto.randomUUID(), userId: u.id, accountId: u.id, providerId: "google",
    })));
    await harness.db.delete(ratingHistory).where(eq(ratingHistory.matchId, f.match.id));
    await harness.db.update(profiles).set({ resultsNotificationsEnabled: false }).where(eq(profiles.userId, f.mvp.id));
    const { calls, sender } = recordingSender();
    await notifyRatingsRevealed(harness.db, sender, f.match.id);
    const personal = calls.find((call) => call.notification.body === "Not enough teammates rated you this time");
    expect(personal?.tokens).toEqual(["token-Played"]);
    expect(calls.flatMap((call) => call.tokens)).not.toContain("token-Maya Brooks");
    expect(calls.filter((call) => call.tokens.includes("token-Played"))).toHaveLength(1);
  });

  it("names the voted MVP, not the top rating, once a vote is settled (#203)", async () => {
    const f = await seed();
    const [playedRow] = await harness.db.select({ id: matchPlayers.id }).from(matchPlayers)
      .where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.played.id)));
    if (!playedRow) throw new Error("Failed to find the voted player");
    await harness.db.insert(matchMvpAwards).values({
      matchId: f.match.id,
      candidateMatchPlayerId: playedRow.id,
      voteCount: 3,
      awardedAt: f.match.ratingsRevealedAt!,
    });
    const { calls, sender } = recordingSender();

    await notifyRatingsRevealed(harness.db, sender, f.match.id);

    const squadCall = calls.find((call) => call.notification.title === "Jama Black Stars 5-1 Unatletico Madrid");
    // Played has only 2 raters, so the push names them without a rating number, and never Maya.
    expect(squadCall?.notification.body).toBe("Played is MVP. See the match card.");
  });
});
