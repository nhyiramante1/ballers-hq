/**
 * Real-database acceptance test for CB-6. This is intentionally excluded from the
 * default suite because it writes isolated rows to the owner's Neon database.
 * Run only with explicit approval: pnpm --filter @campus-ball/web test:integration
 */
import { config as loadEnv } from "dotenv";
import { afterAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { ensureLegacySquad } from "./squad-fixture";

loadEnv({ path: ".env.local", quiet: true });

const { attendanceReports, events, getDb, matchPlayers, matches, users, venues } =
  await import("@campus-ball/db");
const { adjudicateNoShows, lockSnapshotPayload, vouchAttendance } =
  await import("../src/server/match/attendance");

const db = getDb();
const hostId = crypto.randomUUID();
const absentId = crypto.randomUUID();
const witnessId = crypto.randomUUID();
const outsiderId = crypto.randomUUID();
const venueId = crypto.randomUUID();
const matchId = crypto.randomUUID();
const neverLockedId = crypto.randomUUID();
const userIds = [hostId, absentId, witnessId, outsiderId];
const matchIds = [matchId, neverLockedId];

afterAll(async () => {
  await db.delete(attendanceReports).where(inArray(attendanceReports.matchId, matchIds));
  await db.delete(events).where(inArray(events.matchId, matchIds));
  await db.delete(matchPlayers).where(inArray(matchPlayers.matchId, matchIds));
  await db.delete(matches).where(inArray(matches.id, matchIds));
  await db.delete(venues).where(eq(venues.id, venueId));
  await db.delete(users).where(inArray(users.id, userIds));
});

it("marks only the locked roster and lets a qualified witness forgive a no-show", async () => {
  await db.insert(users).values(userIds.map((id, index) => ({
    id,
    name: `Attendance Test ${index}`,
    email: `${id}@example.test`,
  })));
  await db.insert(venues).values({
    id: venueId,
    name: "Attendance Test Field",
    area: "Test",
    lat: 42.928627,
    lng: -85.58033,
    checkinRadiusM: 120,
  });
  const kickoffAt = new Date(Date.now() - 2 * 60 * 60_000);
  // CB-27: matches.squad_id is NOT NULL, so this fixture needs a squad.
  const squadId = await ensureLegacySquad(db, hostId);
  await db.insert(matches).values([
    {
      id: matchId,
      slug: `attendance-${matchId.slice(0, 8)}`,
      squadId,
      hostId,
      venueId,
      kickoffAt,
      durationMin: 60,
      minPlayers: 2,
      status: "locked",
      lockedAt: new Date(kickoffAt.getTime() - 60_000),
    },
    {
      id: neverLockedId,
      slug: `unlocked-${neverLockedId.slice(0, 8)}`,
      squadId,
      hostId,
      venueId,
      kickoffAt,
      durationMin: 60,
      minPlayers: 2,
      status: "filling",
    },
  ]);
  const absentPlayerId = crypto.randomUUID();
  const witnessPlayerId = crypto.randomUUID();
  const joinedLaterPlayerId = crypto.randomUUID();
  const neverLockedPlayerId = crypto.randomUUID();
  await db.insert(matchPlayers).values([
    { id: absentPlayerId, matchId, userId: absentId, rsvp: "in", isVerified: true },
    {
      id: witnessPlayerId,
      matchId,
      userId: witnessId,
      rsvp: "in",
      isVerified: true,
      checkedInAt: kickoffAt,
      attendance: "present",
    },
    { id: joinedLaterPlayerId, matchId, userId: outsiderId, rsvp: "in", isVerified: true },
    { id: neverLockedPlayerId, matchId: neverLockedId, userId: absentId, rsvp: "in", isVerified: true },
  ]);
  await db.insert(events).values({
    kind: "match.locked",
    matchId,
    payload: lockSnapshotPayload([absentPlayerId, witnessPlayerId]),
  });

  await expect(adjudicateNoShows(db, { matchId })).resolves.toEqual([absentPlayerId]);
  await expect(adjudicateNoShows(db, { matchId })).resolves.toEqual([absentPlayerId]);
  await expect(adjudicateNoShows(db, { matchId: neverLockedId }))
    .resolves.toEqual([neverLockedPlayerId]);

  const roster = await db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  expect(roster.find((player) => player.id === absentPlayerId)?.attendance).toBe("no_show");
  expect(roster.find((player) => player.id === witnessPlayerId)?.attendance).toBe("present");
  expect(roster.find((player) => player.id === joinedLaterPlayerId)?.attendance).toBe("unknown");
  const [transferredMatch] = await db.select().from(matches).where(eq(matches.id, matchId));
  expect(transferredMatch?.hostId).toBe(witnessId);

  await expect(vouchAttendance(db, {
    matchId, playerId: absentPlayerId, reporterId: outsiderId,
  })).rejects.toMatchObject({ code: "forbidden" });
  await expect(vouchAttendance(db, {
    matchId, playerId: absentPlayerId, reporterId: absentId,
  })).rejects.toMatchObject({ code: "forbidden" });
  await expect(vouchAttendance(db, {
    matchId, playerId: absentPlayerId, reporterId: witnessId,
  })).resolves.toBe("vouch");

  const [forgiven] = await db.select().from(matchPlayers).where(eq(matchPlayers.id, absentPlayerId));
  expect(forgiven).toMatchObject({ attendance: "present", checkedInAt: null });
  const recorded = await db.select().from(events).where(eq(events.matchId, matchId));
  expect(recorded.map((event) => event.kind)).toEqual(expect.arrayContaining([
    "match.host_transferred",
    "attendance.no_show",
    "attendance.review_due",
    "attendance.close.adjudicated",
    "attendance.vouched",
  ]));
  expect(recorded.find((event) => event.kind === "attendance.review_due")?.userId).toBe(witnessId);
});
