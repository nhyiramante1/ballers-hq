/**
 * Real-database acceptance test for CB-4. This intentionally bypasses OAuth while
 * exercising the exact services used by the public tap-in and host approval routes.
 * Run with: pnpm --filter @campus-ball/web test:integration
 */
import { config as loadEnv } from "dotenv";
import { afterAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { ensureLegacySquad } from "./squad-fixture";

loadEnv({ path: ".env.local", quiet: true });

const { events, getDb, matchPlayers, matches, profiles, users, venues } =
  await import("@campus-ball/db");
const { ApiError } = await import("../src/server/errors");
const { approveGuest, claimShadowProfiles, tapInAsGuest } =
  await import("../src/server/match/guest");

const db = getDb();
const hostId = crypto.randomUUID();
const memberId = crypto.randomUUID();
const outsiderId = crypto.randomUUID();
const venueId = crypto.randomUUID();
const matchId = crypto.randomUUID();
const slug = `guest-${matchId.slice(0, 8)}`;
const userIds = [hostId, memberId, outsiderId];

afterAll(async () => {
  await db.delete(events).where(eq(events.matchId, matchId));
  await db.delete(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  await db.delete(matches).where(eq(matches.id, matchId));
  await db.delete(venues).where(eq(venues.id, venueId));
  await db.delete(profiles).where(inArray(profiles.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
});

it("keeps tap-ins pending, restricts approval to the host, and claims verified shadow history", async () => {
  await db.insert(users).values([
    { id: hostId, name: "Guest Test Host", email: `${hostId}@example.test` },
    { id: memberId, name: "Claiming Member", email: `${memberId}@example.test` },
    { id: outsiderId, name: "Not The Host", email: `${outsiderId}@example.test` },
  ]);
  await db.insert(profiles).values([
    { userId: hostId, displayName: "Guest Test Host" },
    { userId: memberId, displayName: "Claiming Member", snapHandle: "guestballer" },
    { userId: outsiderId, displayName: "Not The Host" },
  ]);
  await db.insert(venues).values({
    id: venueId,
    name: "Guest Test Field",
    area: "Test",
    lat: 42.928627,
    lng: -85.58033,
    checkinRadiusM: 120,
  });
  // CB-27: matches.squad_id is NOT NULL, so this fixture needs a squad.
  const squadId = await ensureLegacySquad(db, hostId);
  await db.insert(matches).values({
    id: matchId,
    slug,
    squadId,
    hostId,
    venueId,
    kickoffAt: new Date(Date.now() + 3 * 60 * 60_000),
    minPlayers: 2,
    status: "filling",
  });

  const pending = await tapInAsGuest(db, slug, {
    name: "Future Member",
    snapHandle: "@@GuestBaller",
  });
  expect(pending.counts).toMatchObject({ confirmed: 0, guestsPending: 1 });
  expect(pending.players[0]).toMatchObject({ displayName: "Future Member", isVerified: false });
  await expect(tapInAsGuest(db, slug, {
    name: "Duplicate",
    snapHandle: "guestballer",
  })).rejects.toMatchObject({ code: "rate_limited" });

  const [shadow] = await db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  expect(shadow).toBeDefined();
  if (!shadow) throw new Error("Guest tap-in did not create a shadow player");
  await expect(approveGuest(db, {
    matchId,
    playerId: shadow.id,
    hostId: outsiderId,
  })).rejects.toBeInstanceOf(ApiError);
  await approveGuest(db, { matchId, playerId: shadow.id, hostId });
  expect((await db.select().from(matchPlayers).where(eq(matchPlayers.id, shadow.id)))[0]?.isVerified).toBe(true);

  expect(await claimShadowProfiles(db, {
    userId: memberId,
    verifiedSnapHandle: "@GuestBaller",
  })).toBe(1);
  const [claimed] = await db.select().from(matchPlayers).where(eq(matchPlayers.id, shadow.id));
  expect(claimed).toMatchObject({ userId: memberId, source: "web_guest", isVerified: true });
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, memberId));
  expect(profile?.claimedShadowAt).not.toBeNull();

  const recorded = await db.select().from(events).where(eq(events.matchId, matchId));
  expect(recorded.map((event) => event.kind)).toEqual(expect.arrayContaining([
    "guest.tapped_in",
    "guest.approved",
    "guest.shadow_claimed",
  ]));
  expect(JSON.stringify(recorded)).not.toContain("guestballer");
});
