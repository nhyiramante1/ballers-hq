/**
 * Real-database acceptance test for CB-2. This bypasses only the OAuth cookie and
 * exercises the same service and transaction functions used by the route handlers.
 * Run with: pnpm --filter @campus-ball/web test:integration
 */
import { config as loadEnv } from "dotenv";
import { afterAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

loadEnv({ path: ".env.local", quiet: true });

const {
  events,
  getDb,
  matchPlayers,
  matchRoles,
  matches,
  profiles,
  users,
  venues,
} = await import("@campus-ball/db");
const { createMatchService } = await import("../src/server/match/service");
const { dropHostAndTransfer, setRsvp } = await import("../src/server/match/rsvp");

const db = getDb();
const service = createMatchService(db);
const hostId = crypto.randomUUID();
const playerId = crypto.randomUUID();
const venueId = crypto.randomUUID();
let matchId: string | null = null;

afterAll(async () => {
  if (matchId) {
    await db.delete(events).where(eq(events.matchId, matchId));
    await db.delete(matchPlayers).where(eq(matchPlayers.matchId, matchId));
    await db.delete(matchRoles).where(eq(matchRoles.matchId, matchId));
    await db.delete(matches).where(eq(matches.id, matchId));
  }
  await db.delete(venues).where(eq(venues.id, venueId));
  await db.delete(profiles).where(inArray(profiles.userId, [hostId, playerId]));
  await db.delete(users).where(inArray(users.id, [hostId, playerId]));
});

it("creates, reads, lists, RSVPs, claims a role, and locks through the real service", async () => {
  await db.insert(users).values([
    { id: hostId, name: "API Host", email: `${hostId}@example.test` },
    { id: playerId, name: "API Player", email: `${playerId}@example.test` },
  ]);
  await db.insert(profiles).values([
    { userId: hostId, displayName: "API Host" },
    { userId: playerId, displayName: "API Player" },
  ]);
  await db.insert(venues).values({
    id: venueId,
    name: "API Test Field",
    area: "Test",
    lat: 42.928627,
    lng: -85.58033,
    checkinRadiusM: 120,
  });

  const created = await service.create({
    venueId,
    kickoffAt: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
    durationMin: 90,
    minPlayers: 2,
    maxPlayers: 12,
    teamMode: "none",
    requiredRoles: ["ball"],
    notes: null,
  }, hostId);
  matchId = created.id;
  expect(created.status).toBe("draft");
  expect(created.venue.checkinRadiusM).toBe(120);
  expect(created.players).toEqual(expect.arrayContaining([
    expect.objectContaining({ userId: hostId, rsvp: "in", isVerified: true }),
  ]));
  expect(created.viewer).toMatchObject({ isHost: true, rsvp: "in" });

  // Publishing is a later route; set the cached projection here so this test can
  // exercise the Phase 1 assurance transition behind CB-2.
  await db.update(matches).set({ status: "filling" }).where(eq(matches.id, created.id));
  await setRsvp(db, { matchId: created.id, userId: hostId, requested: "conditional" });
  const roleClaimed = await service.claimRole(created.id, { kind: "ball" }, hostId);
  expect(roleClaimed.status).toBe("filling");

  await setRsvp(db, { matchId: created.id, userId: playerId, requested: "in" });
  const locked = await service.get(created.id, hostId);
  expect(locked.status).toBe("locked");
  expect(locked.counts.confirmed).toBe(2);
  expect(locked.players.every((player) => player.rsvp === "in")).toBe(true);

  const atRisk = await service.releaseRole(created.id, { kind: "ball" }, hostId);
  expect(atRisk.status).toBe("at_risk");
  const relocked = await service.claimRole(created.id, { kind: "ball" }, hostId);
  expect(relocked.status).toBe("locked");
  expect(relocked.lockedAt).toBe(locked.lockedAt);
  await dropHostAndTransfer(db, {
    matchId: created.id,
    hostId,
    nomineeId: playerId,
  });
  const transferred = await service.get(created.id, hostId);
  expect(transferred.hostId).toBe(playerId);
  expect(transferred.players.find((player) => player.userId === hostId)?.rsvp).toBe("out");
  expect(transferred.viewer.isHost).toBe(false);
  const recorded = await db.select().from(events).where(eq(events.matchId, created.id));
  expect(recorded.some((event) => event.kind === "match.at_risk")).toBe(true);
  expect(recorded.some((event) => event.kind === "match.host_transferred")).toBe(true);
  expect((await service.list(hostId)).some((match) => match.id === created.id)).toBe(true);
});
