import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, events, matchPlayers, matches, profiles, pushTokens, ratings, squadMembers, squads, userBlocks, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPlayer } from "../match/add-player";
import type { ApnsSender, PushNotification } from "./apns";
import { newPlayerToRateCopy, notifyNewPlayerToRate } from "./new-player-to-rate";

/**
 * #368 against migrated PostgreSQL. A player added after full time, once people have rated, is
 * someone new for them to rate — the 10-24 Mandem FC game, where Carmel was added after full time.
 */
describe("#368 New player to rate", () => {
  let harness: TestDatabase;
  beforeEach(async () => { harness ??= await createTestDatabase(); await harness.reset(); });
  afterAll(async () => harness?.close());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  function recordingSender() {
    const calls: { tokens: readonly string[]; notification: PushNotification }[] = [];
    const sender: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map(token => ({ token, status: 200, outcome: "delivered" as const }));
    };
    return { calls, sender };
  }

  async function person(name: string, options: { resultsOff?: boolean } = {}) {
    const [row] = await harness.db.insert(users).values({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com` }).returning();
    if (!row) throw new Error('Failed to seed user');
    await harness.db.insert(accounts).values({ id: crypto.randomUUID(), userId: row.id, accountId: row.id, providerId: "google" });
    await harness.db.insert(profiles).values({ userId: row.id, displayName: name, resultsNotificationsEnabled: !options.resultsOff });
    await harness.db.insert(pushTokens).values({ userId: row.id, token: `token-${name}`, platform: "ios" });
    return row;
  }

  /** A finished game, revealing in 14 h. Everyone but Carmel played; some have rated. */
  async function world() {
    const now = new Date();
    const [host, rated1, rated2, unrated, quiet, blocker, carmel] = await Promise.all([
      person("Host"), person("Rated One"), person("Rated Two"), person("Not Rated"),
      person("Quiet", { resultsOff: true }), person("Blocker"), person("Carmel Endalkachew"),
    ]);
    const everyone = [host, rated1, rated2, unrated, quiet, blocker, carmel];
    const [squad] = await harness.db.insert(squads).values({ name: "Mandem Fc", normalizedHandle: `mandem-${crypto.randomUUID()}`, createdBy: host.id, timezone: "America/Detroit" }).returning();
    if (!squad) throw new Error('Failed to seed squad');
    await harness.db.insert(squadMembers).values(everyone.map(user => ({ squadId: squad.id, userId: user.id })));
    const [venue] = await harness.db.insert(venues).values({ name: "Field", area: "Campus", lat: 1, lng: 1 }).returning();
    if (!venue) throw new Error('Failed to seed venue');
    const kickoff = new Date(now.getTime() - 3 * 60 * 60_000);
    const [match] = await harness.db.insert(matches).values({ slug: `m-${crypto.randomUUID().slice(0, 8)}`, squadId: squad.id, hostId: host.id,
      venueId: venue.id, title: "Manchester UTD - a cry for help", kickoffAt: kickoff, durationMin: 60, minPlayers: 2, status: "completed",
      endedAt: new Date(kickoff.getTime() + 60 * 60_000), ratingsRevealAt: new Date(now.getTime() + 14 * 60 * 60_000) }).returning();
    if (!match?.ratingsRevealAt) throw new Error('Failed to seed match and reveal deadline');
    const ratingsRevealAt = match.ratingsRevealAt;
    await harness.db.insert(matchPlayers).values([host, rated1, rated2, unrated, quiet, blocker].map(user => ({
      matchId: match.id, userId: user.id, rsvp: "in" as const, isVerified: true, attendance: "present" as const, checkedInAt: kickoff })));
    await harness.db.insert(ratings).values([
      { matchId: match.id, raterId: rated1.id, rateeId: rated2.id, overall: 80 },
      { matchId: match.id, raterId: rated2.id, rateeId: rated1.id, overall: 80 },
      { matchId: match.id, raterId: quiet.id, rateeId: rated1.id, overall: 80 },
      { matchId: match.id, raterId: blocker.id, rateeId: rated1.id, overall: 80 },
    ]);
    await harness.db.insert(userBlocks).values({ blockerId: blocker.id, blockedUserId: carmel.id });
    const deliveries = async () => (await harness.db.select().from(events)
      .where(and(eq(events.matchId, match.id), eq(events.kind, "notification.new_player_to_rate.delivery")))).map(row => row.userId).sort();
    return { now, host, rated1, rated2, unrated, quiet, blocker, carmel, match: { ...match, ratingsRevealAt }, deliveries };
  }

  it("adding Carmel after full time tells exactly the players who rated and can rate him", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    // Not: the host and "Not Rated" (no rating yet; the existing prompts cover them), "Quiet"
    // (results pushes off), "Blocker" (a block either way), or Carmel himself.
    expect(await w.deliveries()).toEqual([w.rated1.id, w.rated2.id].sort());
    const [carmelRow] = await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, w.match.id), eq(matchPlayers.userId, w.carmel.id)));
    expect(carmelRow).toMatchObject({ attendance: "present" });
  });

  it("sends the copy once per recipient, to the rate screen", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    const { calls, sender } = recordingSender();
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    expect(await notifyNewPlayerToRate(harness.db, sender, w.match.id, w.carmel.id)).toEqual({ claimed: 2 });
    expect(await notifyNewPlayerToRate(harness.db, sender, w.match.id, w.carmel.id)).toEqual({ claimed: 0 });
    expect(calls.flatMap(call => call.tokens).sort()).toEqual(["token-Rated One", "token-Rated Two"]);
    const copy = newPlayerToRateCopy("Carmel Endalkachew", "Manchester UTD - a cry for help", w.match.ratingsRevealAt, "America/Detroit");
    const [first] = calls;
    if (!first) throw new Error('No notification was sent');
    expect(first.notification).toMatchObject({ title: copy.title, body: copy.body });
    expect(JSON.stringify(first.notification)).toContain(`/rate/${w.match.id}`);
  });

  it("skips anyone who has already rated the new player", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    await harness.db.insert(ratings).values({ matchId: w.match.id, raterId: w.rated1.id, rateeId: w.carmel.id, overall: 85 });
    await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id);
    expect(await w.deliveries()).toEqual([w.rated2.id]);
  });

  it("sends nothing once ratings are revealed or the window has closed", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    expect(await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id, new Date(w.match.ratingsRevealAt.getTime() + 1000))).toEqual({ claimed: 0 });
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date() }).where(eq(matches.id, w.match.id));
    expect(await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id)).toEqual({ claimed: 0 });
  });

  it("sends nothing for a member on the roster who did not play, while the window is open", async () => {
    const w = await world();
    await harness.db.insert(matchPlayers).values({ matchId: w.match.id, userId: w.carmel.id, rsvp: "in", isVerified: true, attendance: "unknown" });
    expect(await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id)).toEqual({ claimed: 0 });
  });

  it("never sends the new player their own push, even after they rate others", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    await harness.db.insert(ratings).values({ matchId: w.match.id, raterId: w.carmel.id, rateeId: w.rated1.id, overall: 82 });
    await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id);
    expect(await w.deliveries()).toEqual([w.rated1.id, w.rated2.id].sort());
  });

  it("sends nothing for a player added before kickoff, who has not played yet", async () => {
    const w = await world();
    const future = new Date(w.now.getTime() + 24 * 60 * 60_000);
    await harness.db.update(matches).set({ kickoffAt: future, endedAt: null, status: "filling", ratingsRevealAt: null }).where(eq(matches.id, w.match.id));
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    expect(await w.deliveries()).toEqual([]);
  });

  it("uses a fresh clock before each delivery if an earlier send crosses the deadline", async () => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(w.now);
    let sent = 0;
    const sender: ApnsSender = async tokens => {
      sent++;
      vi.setSystemTime(new Date(w.match.ratingsRevealAt.getTime() + 1));
      return tokens.map(token => ({ token, status: 200, outcome: 'delivered' as const }));
    };
    expect(await notifyNewPlayerToRate(harness.db, sender, w.match.id, w.carmel.id)).toEqual({ claimed: 2 });
    expect(sent).toBe(1);
  });

  it.each(['block', 'reverse block', 'leave', 'suspend recipient', 'delete recipient', 'delete ratee', 'suspend ratee', 'reveal', 'cancel', 'already rated', 'suspend squad'] as const)(
    'rechecks %s between recipient deliveries', async change => {
      const w = await world();
      await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
      await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
      let sent = 0;
      const sender: ApnsSender = async tokens => {
        sent++;
        const other = tokens.includes('token-Rated One') ? w.rated2 : w.rated1;
        if (change === 'block' || change === 'reverse block') await harness.db.insert(userBlocks).values({
          blockerId: change === 'block' ? w.carmel.id : other.id,
          blockedUserId: change === 'block' ? other.id : w.carmel.id,
        });
        if (change === 'leave') await harness.db.delete(squadMembers).where(eq(squadMembers.userId, other.id));
        if (change === 'suspend recipient') await harness.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, other.id));
        if (change === 'delete recipient') await harness.db.delete(accounts).where(eq(accounts.userId, other.id));
        if (change === 'delete ratee') await harness.db.delete(accounts).where(eq(accounts.userId, w.carmel.id));
        if (change === 'suspend ratee') await harness.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, w.carmel.id));
        if (change === 'reveal') await harness.db.update(matches).set({ ratingsRevealedAt: new Date() }).where(eq(matches.id, w.match.id));
        if (change === 'cancel') await harness.db.update(matches).set({ cancelledAt: new Date() }).where(eq(matches.id, w.match.id));
        if (change === 'already rated') await harness.db.insert(ratings).values({ matchId: w.match.id, raterId: other.id, rateeId: w.carmel.id, overall: 80 });
        if (change === 'suspend squad') await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, w.match.squadId));
        return tokens.map(token => ({ token, status: 200, outcome: 'delivered' as const }));
      };
      expect(await notifyNewPlayerToRate(harness.db, sender, w.match.id, w.carmel.id)).toEqual({ claimed: 2 });
      expect(sent).toBe(1);
    },
  );

  it.each(['home', 'away'] as const)('honors opponent opt-in and withdrawal for a new %s player', async side => {
    const w = await world();
    await addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id });
    await harness.db.delete(events).where(eq(events.kind, "notification.new_player_to_rate.delivery"));
    const [away] = await harness.db.insert(squads).values({ name: 'Away', normalizedHandle: crypto.randomUUID(), createdBy: w.rated1.id }).returning();
    if (!away) throw new Error('Failed to seed away squad');
    await harness.db.update(matches).set({ awaySquadId: away.id, awaySquadAcceptedAt: w.now, homeSquadAcceptedAt: w.now }).where(eq(matches.id, w.match.id));
    for (const member of side === 'home' ? [w.rated1, w.rated2] : [w.carmel]) {
      await harness.db.delete(squadMembers).where(eq(squadMembers.userId, member.id));
      await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
      await harness.db.update(matchPlayers).set({ squadId: away.id }).where(and(eq(matchPlayers.matchId, w.match.id), eq(matchPlayers.userId, member.id)));
    }
    expect(await notifyNewPlayerToRate(harness.db, null, w.match.id, w.carmel.id)).toEqual({ claimed: 0 });
    await harness.db.update(profiles).set({ allowCrossSquadRatings: true }).where(eq(profiles.userId, w.carmel.id));
    let sent = 0;
    const sender: ApnsSender = async tokens => {
      sent++;
      await harness.db.update(profiles).set({ allowCrossSquadRatings: false }).where(eq(profiles.userId, w.carmel.id));
      return tokens.map(token => ({ token, status: 200, outcome: 'delivered' as const }));
    };
    expect(await notifyNewPlayerToRate(harness.db, sender, w.match.id, w.carmel.id)).toEqual({ claimed: 2 });
    expect(sent).toBe(1);
  });

  it('keeps the committed player addition when notification processing fails', async () => {
    const w = await world();
    const failure = new Error('Notification database unavailable');
    const notificationModule = await import('./new-player-to-rate');
    vi.spyOn(notificationModule, 'notifyNewPlayerToRate').mockRejectedValueOnce(failure);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(addPlayer(harness.db, { matchId: w.match.id, hostId: w.host.id, userId: w.carmel.id })).resolves.toBeUndefined();
    const [added] = await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, w.match.id), eq(matchPlayers.userId, w.carmel.id)));
    expect(added?.attendance).toBe('present');
    expect(log).toHaveBeenCalledWith('[push] New player to rate failed', expect.objectContaining({ error: failure }));
  });
});
