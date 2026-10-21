import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  attendanceReports,
  events,
  matchPlayers,
  matches,
  profiles,
  ratings,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { submitRating } from "../rating/service";
import { adjudicateNoShows, undoAttendanceVouch, vouchAttendance, correctVouchedArrival } from "./attendance";
import { createMatchService } from "./service";
import { addPlayer } from "./add-player";
import { repairVouchArrivals } from "./vouch-arrival-repair";

const NOW = new Date("2026-09-29T22:00:00.000Z");
const KICKOFF = new Date("2026-09-29T20:00:00.000Z");

describe("played never-locked attendance against a real database", () => {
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
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(), userId: user.id,
      accountId: crypto.randomUUID(), providerId: "google",
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seedMatch(cancelled = false, verificationSkipped: boolean | null = false) {
    const host = await seedUser("Host");
    const player = await seedUser("Player");
    const [squad] = await harness.db.insert(squads).values({
      name: `Attendance ${crypto.randomUUID().slice(0, 8)}`,
      normalizedHandle: `attendance-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!squad) throw new Error("Failed to seed squad");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: host.id, role: "owner" },
      { squadId: squad.id, userId: player.id },
    ]);
    const [venue] = await harness.db.insert(venues).values({
      name: "Attendance Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!venue) throw new Error("Failed to seed venue");
    const [match] = await harness.db.insert(matches).values({
      slug: `attendance-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 60,
      minPlayers: 3,
      status: cancelled ? "cancelled" : "filling",
      cancelledAt: cancelled ? new Date(KICKOFF.getTime() - 60_000) : null,
      lockedAt: null,
      ratingsRevealAt: new Date("2099-01-01T00:00:00.000Z"),
    }).returning();
    if (!match) throw new Error("Failed to seed match");
    const rows = await harness.db.insert(matchPlayers).values([
      {
        matchId: match.id, userId: host.id, rsvp: "in", isVerified: true,
        checkedInAt: KICKOFF, attendance: "present",
      },
      { matchId: match.id, userId: player.id, rsvp: "in", isVerified: true },
    ]).returning();
    const absent = rows.find((row) => row.userId === player.id);
    if (!absent) throw new Error("Failed to seed absent player");
    if (verificationSkipped !== null) {
      await harness.db.insert(events).values({
        kind: "attendance.present",
        matchId: match.id,
        userId: host.id,
        payload: { verificationSkipped },
      });
    }
    return { host, player, squad, match, absent };
  }

  async function addAbsentPlayer(world: Awaited<ReturnType<typeof seedMatch>>, name: string) {
    const user = await seedUser(name);
    await harness.db.insert(squadMembers).values({ squadId: world.squad.id, userId: user.id });
    const [row] = await harness.db.insert(matchPlayers).values({
      matchId: world.match.id,
      userId: user.id,
      rsvp: "in",
      isVerified: true,
    }).returning();
    if (!row) throw new Error("Failed to seed absent teammate");
    return { user, row };
  }

  async function lockWithSnapshot(world: Awaited<ReturnType<typeof seedMatch>>, playerIds: string[]) {
    const lockedAt = new Date(KICKOFF.getTime() - 3 * 60 * 60_000);
    await harness.db.update(matchPlayers).set({ rsvpAt: new Date(KICKOFF.getTime() - 4 * 60 * 60_000) })
      .where(eq(matchPlayers.matchId, world.match.id));
    await harness.db.update(matches).set({ status: "locked", lockedAt }).where(eq(matches.id, world.match.id));
    await harness.db.insert(events).values({ kind: "match.locked", matchId: world.match.id,
      createdAt: lockedAt, payload: { confirmedPlayerIds: playerIds } });
  }

  it.each(["home", "away"] as const)("marks a post-lock %s confirmation and permits the normal same-side vouch", async side => {
    const f = await seedMatch();
    const [hostRow] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id)));
    if (!hostRow) throw new Error("Missing host row");
    const awayOwner = await seedUser("AwayOwner");
    const [away] = await harness.db.insert(squads).values({ name: "Away",
      normalizedHandle: `away-${crypto.randomUUID()}`, createdBy: awayOwner.id }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: awayOwner.id, role: "owner" });
    await harness.db.update(matches).set({ awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(KICKOFF.getTime() - 4 * 60 * 60_000) }).where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ squadId: f.squad.id }).where(eq(matchPlayers.matchId, f.match.id));
    const [awayRow] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id,
      userId: awayOwner.id, squadId: away.id, rsvp: "in", isVerified: true,
      checkedInAt: KICKOFF, attendance: "present" }).returning();
    if (!awayRow) throw new Error("Missing away player");
    await lockWithSnapshot(f, [hostRow.id, awayRow.id]);
    await harness.db.update(matchPlayers).set({ squadId: side === "home" ? f.squad.id : away.id,
      rsvpAt: new Date(KICKOFF.getTime() - 60_000) }).where(eq(matchPlayers.id, f.absent.id));
    if (side === "away") await harness.db.insert(squadMembers).values({ squadId: away.id, userId: f.player.id });
    expect(f.absent.checkedInAt).toBeNull();
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW })).resolves.toEqual([f.absent.id]);
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]?.attendance)
      .toBe("no_show");
    const closeEvents = await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id),
      eq(events.kind, "attendance.close.adjudicated")));
    expect(closeEvents[0]?.payload).toMatchObject({ snapshotSource: "locked_and_confirmed_at_close" });
    await expect(vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id,
      reporterId: side === "home" ? f.host.id : awayOwner.id, now: NOW })).resolves.toBe("vouch");
  });

  it('vouch, undo and host-add never award a founding badge', async () => {
    vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2099-01-01T00:00:00Z');
    try {
      const f = await seedMatch();
      await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
      expect((await harness.db.select().from(profiles).where(eq(profiles.userId, f.player.id)))[0]?.ogBadgeRevealedAt).toBeNull();
      await undoAttendanceVouch(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
      await addPlayer(harness.db, { matchId: f.match.id, hostId: f.host.id, userId: f.player.id, name: 'Player', now: NOW });
      expect((await harness.db.select().from(profiles).where(eq(profiles.userId, f.player.id)))[0]?.ogBadgeRevealedAt).toBeNull();
    } finally { vi.unstubAllEnvs(); }
  });

  it('keeps an earned badge when a vouch is undone', async () => {
    const f = await seedMatch(), stamp = new Date('2026-09-01T12:00:00Z');
    await harness.db.update(profiles).set({ ogBadgeRevealedAt: stamp }).where(eq(profiles.userId, f.player.id));
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
    await undoAttendanceVouch(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
    expect((await harness.db.select().from(profiles).where(eq(profiles.userId, f.player.id)))[0]?.ogBadgeRevealedAt).toEqual(stamp);
  });

  it("keeps post-lock checked-in, waitlisted, unverified and host-added rows untouched", async () => {
    const f = await seedMatch();
    const checked = await addAbsentPlayer(f, "CheckedLate");
    await harness.db.update(matchPlayers).set({ attendance: "late", checkedInAt: KICKOFF })
      .where(eq(matchPlayers.id, checked.row.id));
    const [hostRow] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id)));
    if (!hostRow) throw new Error("Missing host");
    await lockWithSnapshot(f, [hostRow.id]);
    const lateAt = new Date(KICKOFF.getTime() - 60_000);
    await harness.db.update(matchPlayers).set({ rsvpAt: lateAt })
      .where(inArray(matchPlayers.id, [f.absent.id, checked.row.id]));
    const extras = await harness.db.insert(matchPlayers).values([
      { matchId: f.match.id, guestName: "Added", source: "host_added", rsvp: "in", isVerified: true, rsvpAt: lateAt },
      { matchId: f.match.id, guestName: "Approved guest", source: "web_guest", rsvp: "in", isVerified: true, rsvpAt: lateAt },
      { matchId: f.match.id, guestName: "Pending guest", source: "web_guest", rsvp: "in", isVerified: false, rsvpAt: lateAt },
      { matchId: f.match.id, guestName: "Waiting", source: "web_guest", rsvp: "waitlist", isVerified: true, rsvpAt: lateAt },
    ]).returning();
    expect(extras).toHaveLength(4);
    const approved = extras.find(row => row.guestName === "Approved guest")!;
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW }))
      .resolves.toEqual(expect.arrayContaining([f.absent.id, approved.id]));
    const rows = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id));
    expect(rows.filter(row => row.attendance === "no_show")).toHaveLength(2);
    expect(rows.find(row => row.id === checked.row.id)).toMatchObject({ attendance: "late", checkedInAt: KICKOFF });
    for (const original of extras.filter(row => row.id !== approved.id)) {
      expect(rows.find(row => row.id === original.id)).toMatchObject({ attendance: "unknown", checkedInAt: null });
    }
  });

  it.each([[-150, false], [-119, true]] as const)("preserves the locked player's dropout rule at kickoff offset %s", async (minutes, counts) => {
    const f = await seedMatch();
    await lockWithSnapshot(f, [f.absent.id]);
    const outAt = new Date(KICKOFF.getTime() + minutes * 60_000);
    await harness.db.update(matchPlayers).set({ rsvp: "out", rsvpAt: outAt }).where(eq(matchPlayers.id, f.absent.id));
    await harness.db.insert(events).values({ kind: "rsvp.out", matchId: f.match.id, userId: f.player.id, createdAt: outAt });
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW }))
      .resolves.toEqual(counts ? [f.absent.id] : []);
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]?.attendance)
      .toBe(counts ? "no_show" : "unknown");
  });

  it("resolves a claimed lock-snapshot guest and the same confirmed member once", async () => {
    const f = await seedMatch();
    const shadowId = crypto.randomUUID();
    await lockWithSnapshot(f, [shadowId]);
    await harness.db.insert(events).values({ kind: "guest.shadow_claimed", matchId: f.match.id,
      payload: { shadowPlayerId: shadowId, resolvedPlayerId: f.absent.id } });
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW })).resolves.toEqual([f.absent.id]);
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW })).resolves.toEqual([f.absent.id]);
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id),
      eq(events.kind, "attendance.no_show")))).toHaveLength(1);
  });

  it("retains the safe skip for a legacy locked match without a recoverable snapshot", async () => {
    const f = await seedMatch();
    await harness.db.update(matches).set({ lockedAt: KICKOFF }).where(eq(matches.id, f.match.id));
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now: NOW })).resolves.toEqual([]);
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]?.attendance)
      .toBe("unknown");
  });

  it("refuses new attendance close until grace expires without writing an absent mark", async () => {
    const world = await seedMatch();
    const end = new Date(KICKOFF.getTime() + world.match.durationMin * 60_000);
    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id,
      now: new Date(end.getTime() + 19 * 60_000) })).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, world.absent.id)))[0]?.attendance)
      .toBe("unknown");
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, world.match.id),
      eq(events.kind, "attendance.close.adjudicated")))).toHaveLength(0);
    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id,
      now: new Date(end.getTime() + 20 * 60_000) })).resolves.toEqual([world.absent.id]);
  });

  it("preserves an already scheduled legacy closing job and its original no-show partition", async () => {
    const world = await seedMatch();
    const end = new Date(KICKOFF.getTime() + world.match.durationMin * 60_000);
    await harness.db.insert(events).values({ kind: "qstash.scheduled", matchId: world.match.id,
      payload: { kind: "attendance_close", messageId: "legacy", notBefore: end.toISOString() } });
    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: end }))
      .resolves.toEqual([world.absent.id]);
    expect((await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, world.match.id),
      eq(matchPlayers.userId, world.host.id))))[0]?.attendance).toBe("present");
    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id,
      now: new Date(end.getTime() + 20 * 60_000) })).resolves.toEqual([world.absent.id]);
  });

  it("does not let a job from the previous kickoff relax the new attendance boundary", async () => {
    const world = await seedMatch();
    const end = new Date(KICKOFF.getTime() + world.match.durationMin * 60_000);
    await harness.db.insert(events).values({ kind: "qstash.scheduled", matchId: world.match.id,
      payload: { kind: "attendance_close", messageId: "previous", notBefore: new Date(end.getTime() - 60_000).toISOString() } });
    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: end }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it("marks the confirmed roster, records its source, then lets a vouch unlock rating", async () => {
    const world = await seedMatch();

    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW }))
      .resolves.toEqual([world.absent.id]);
    expect((await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, world.absent.id)))[0]?.attendance).toBe("no_show");
    expect((await harness.db.select().from(events).where(and(
      eq(events.matchId, world.match.id), eq(events.kind, "attendance.close.adjudicated"),
    )))[0]?.payload).toMatchObject({ snapshotSource: "confirmed_at_close" });

    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id,
      playerId: world.absent.id,
      reporterId: world.host.id,
      now: NOW,
    })).resolves.toBe("vouch");
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.absent.id,
      raterId: world.host.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.absent.id });
    expect(await harness.db.select().from(ratings)).toHaveLength(1);
  });

  it("still skips a cancelled match", async () => {
    const world = await seedMatch(true);

    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW }))
      .resolves.toEqual([]);
    expect((await harness.db.select().from(events).where(and(
      eq(events.matchId, world.match.id), eq(events.kind, "attendance.close.skipped"),
    )))[0]?.payload).toEqual({ reason: "cancelled" });
  });

  it("lets a vouched participant vouch for another absent teammate", async () => {
    const world = await seedMatch();
    const teammate = await addAbsentPlayer(world, "Teammate");
    await adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW });

    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now: NOW,
    })).resolves.toBe("vouch");
    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: teammate.row.id, reporterId: world.player.id, now: NOW,
    })).resolves.toBe("vouch");

    await expect(harness.db.select({ attendance: matchPlayers.attendance })
      .from(matchPlayers).where(eq(matchPlayers.id, teammate.row.id)))
      .resolves.toEqual([{ attendance: "present" }]);
  });

  it("never lets somebody vouch for themselves", async () => {
    const world = await seedMatch();
    await adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW });

    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.player.id, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses player-led repair on a geofence-bypassed check-in, but keeps the host's vouch", async () => {
    const world = await seedMatch(false, true);
    await adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW });

    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.player.id, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now: NOW,
    })).resolves.toBe("vouch");
  });

  it("keeps the action on the teammate side from both home and away chairs", async () => {
    const world = await seedMatch();
    const awayVoucher = await seedUser("Away Voucher");
    const [awaySquad] = await harness.db.insert(squads).values({
      name: `Away ${crypto.randomUUID().slice(0, 8)}`,
      normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayVoucher.id,
    }).returning();
    if (!awaySquad) throw new Error("Failed to seed away squad");
    await harness.db.insert(squadMembers).values([
      { squadId: awaySquad.id, userId: awayVoucher.id, role: "owner" },
      { squadId: awaySquad.id, userId: world.player.id },
    ]);
    await harness.db.update(matches).set({
      awaySquadId: awaySquad.id,
      awaySquadAcceptedAt: new Date(KICKOFF.getTime() - 60_000),
    }).where(eq(matches.id, world.match.id));
    await harness.db.update(matchPlayers).set({ squadId: awaySquad.id })
      .where(eq(matchPlayers.id, world.absent.id));
    await harness.db.insert(matchPlayers).values({
      matchId: world.match.id,
      squadId: awaySquad.id,
      userId: awayVoucher.id,
      rsvp: "in",
      isVerified: true,
      checkedInAt: KICKOFF,
      attendance: "present",
    });
    await adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW });

    const service = createMatchService(harness.db);
    const home = await service.get(world.match.id, world.host.id);
    const away = await service.get(world.match.id, awayVoucher.id);
    expect(home.players.find((player) => player.id === world.absent.id)?.canVouchAttendance).toBe(false);
    expect(away.players.find((player) => player.id === world.absent.id)?.canVouchAttendance).toBe(true);
    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: awayVoucher.id, now: NOW,
    })).resolves.toBe("vouch");
  });

  it.each([false, true])("adds a newly joined member as attended during/after the match (ended=%s), without duplicate roster rows", async (ended) => {
    const world = await seedMatch();
    const now = new Date();
    const kickoffAt = new Date(now.getTime() - 10 * 60_000);
    await harness.db.update(matches).set({ kickoffAt, durationMin: 90, endedAt: ended ? new Date(now.getTime() - 60_000) : null }).where(eq(matches.id, world.match.id));
    const newcomer = await seedUser("NewMember");
    await harness.db.insert(squadMembers).values({ squadId: world.squad.id, userId: newcomer.id });
    await addPlayer(harness.db, { matchId: world.match.id, hostId: world.host.id, userId: newcomer.id, now });
    await addPlayer(harness.db, { matchId: world.match.id, hostId: world.host.id, userId: newcomer.id, now: new Date(now.getTime() + 1000) });
    const rows = await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, world.match.id), eq(matchPlayers.userId, newcomer.id)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "app", rsvp: "in", attendance: "present", checkedInAt: now });
    if (ended) {
      await expect(submitRating(harness.db, { matchId: world.match.id, playerId: world.absent.id, raterId: newcomer.id, input: { stars: 4 }, now }))
        .rejects.toMatchObject({ code: "forbidden" });
      await addPlayer(harness.db, { matchId: world.match.id, hostId: world.host.id, userId: world.player.id, now });
      await expect(submitRating(harness.db, { matchId: world.match.id, playerId: world.absent.id, raterId: newcomer.id, input: { stars: 4 }, now }))
        .resolves.toMatchObject({ playerId: world.absent.id });
      await expect(submitRating(harness.db, { matchId: world.match.id, playerId: rows[0]!.id, raterId: world.host.id, input: { stars: 4 }, now }))
        .resolves.toMatchObject({ playerId: rows[0]!.id });
    }
    await addPlayer(harness.db, { matchId: world.match.id, hostId: world.host.id, name: "Evening Guest", now: new Date(now.getTime() + 120 * 60_000) });
    await harness.db.update(matches).set({ratingsRevealedAt:now}).where(eq(matches.id,world.match.id));
    await expect(addPlayer(harness.db, { matchId: world.match.id, hostId: world.host.id, name: "Closed Guest", now: new Date(now.getTime() + 120 * 60_000) }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it.each(["owner", "manager"] as const)("lets a squad %s add arrivals but refuses a non-member target", async role => {
    const world = await seedMatch();
    const now = new Date();
    await harness.db.update(matches).set({ kickoffAt: new Date(now.getTime() - 10 * 60_000), durationMin: 90 }).where(eq(matches.id, world.match.id));
    await harness.db.update(squadMembers).set({ role }).where(and(eq(squadMembers.squadId, world.squad.id), eq(squadMembers.userId, world.player.id)));
    await addPlayer(harness.db, { matchId: world.match.id, hostId: world.player.id, name: "Walk-on Guest", now });
    await expect(addPlayer(harness.db, { matchId: world.match.id, hostId: world.player.id, userId: world.player.id, now }))
      .rejects.toMatchObject({ code: "forbidden" });
    const outsider = await seedUser("Outsider");
    await expect(addPlayer(harness.db, { matchId: world.match.id, hostId: world.player.id, userId: outsider.id, now }))
      .rejects.toMatchObject({ code: "forbidden" });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.guestName, "Walk-on Guest")))[0])
      .toMatchObject({ attendance: "present", checkedInAt: now, source: "host_added" });
    expect((await createMatchService(harness.db).get(world.match.id, world.player.id)).viewer.canAddPlayer).toBe(true);
  });

  it("repairs only four explicitly selected legacy vouches on the approved match, dry run first", async () => {
    const world = await seedMatch();
    await harness.db.update(matches).set({ kickoffAt: new Date("2026-10-18T21:00:00.000Z") }).where(eq(matches.id, world.match.id));
    const selected = [world.absent.id];
    for (let index = 0; index < 3; index += 1) {
      const user = await seedUser(`Repair${index}`);
      const [row] = await harness.db.insert(matchPlayers).values({ matchId: world.match.id, userId: user.id, rsvp: "in", isVerified: true }).returning();
      selected.push(row!.id);
    }
    await harness.db.update(matchPlayers).set({ attendance: "present", checkedInAt: null }).where(inArray(matchPlayers.id, selected));
    await harness.db.insert(events).values(selected.map(playerId => ({ matchId: world.match.id, kind: "attendance.vouched", createdAt: new Date("2026-10-18T22:00:00.000Z"), payload: { playerId, reporterId: world.host.id } })));
    const options = { matchId: world.match.id, playerIds: selected };
    const report = await repairVouchArrivals(harness.db, options);
    expect((await repairVouchArrivals(harness.db, { matchId: world.match.id })).rows).toHaveLength(4);
    expect(report.changed).toBe(0);
    expect(report.rows.every(row => row.minutesLate === 60 && row.attendance === "late")).toBe(true);
    expect((await harness.db.select().from(matchPlayers).where(inArray(matchPlayers.id, selected))).every(row => row.checkedInAt === null)).toBe(true);
    await expect(repairVouchArrivals(harness.db, { ...options, apply: true })).rejects.toThrow("fingerprint");
    expect((await repairVouchArrivals(harness.db, { ...options, apply: true, expectedFingerprint: report.fingerprint })).changed).toBe(4);
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, world.absent.id)))[0])
      .toMatchObject({ checkedInAt: new Date("2026-10-18T22:00:00.000Z"), attendance: "late" });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.userId, world.host.id)))[0]?.checkedInAt).toEqual(KICKOFF);
    await expect(repairVouchArrivals(harness.db, options)).rejects.toThrow("legacy vouch");
    expect((await repairVouchArrivals(harness.db, { matchId: world.match.id })).rows).toHaveLength(0);
  });

  it("records each arrival, clears it on undo, and preserves host redo indefinitely", async () => {
    const world = await seedMatch();
    for (let iteration = 0; iteration < 3; iteration += 1) {
      const now = new Date(NOW.getTime() + iteration * 60_000);
      await vouchAttendance(harness.db, { matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now });
      expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, world.absent.id)))
        .toMatchObject([{ attendance: "present", checkedInAt: KICKOFF }]);
      expect((await createMatchService(harness.db).get(world.match.id, world.host.id)).players.find(player => player.id === world.absent.id))
        .toMatchObject({ canUndoAttendanceVouch: true });
      await undoAttendanceVouch(harness.db, { matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now });
      expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, world.absent.id)))
        .toMatchObject([{ attendance: "no_show", checkedInAt: null }]);
      expect((await createMatchService(harness.db).get(world.match.id, world.host.id)).players.find(player => player.id === world.absent.id))
        .toMatchObject({ canVouchAttendance: true });
    }
  });

  it("keeps the vouch author and lets the host restore the no-show during review", async () => {
    const world = await seedMatch();
    const voucher = await addAbsentPlayer(world, "Voucher");
    await adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW });
    await vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: voucher.row.id, reporterId: world.host.id, now: NOW,
    });
    await vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: voucher.user.id, now: NOW,
    });

    await expect(harness.db.select({
      reporterId: attendanceReports.reporterId,
      subjectId: attendanceReports.subjectId,
    }).from(attendanceReports).where(and(
      eq(attendanceReports.matchId, world.match.id),
      eq(attendanceReports.subjectId, world.player.id),
    ))).resolves.toEqual([{ reporterId: voucher.user.id, subjectId: world.player.id }]);

    const detail = await createMatchService(harness.db).get(world.match.id, world.host.id);
    expect(detail.players.find((player) => player.id === world.absent.id)).toMatchObject({
      attendanceVouchedBy: { userId: voucher.user.id, displayName: "Voucher" },
      canUndoAttendanceVouch: true,
    });

    await expect(undoAttendanceVouch(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: world.host.id, now: NOW,
    })).resolves.toBe("undone");
    await expect(harness.db.select({ attendance: matchPlayers.attendance })
      .from(matchPlayers).where(eq(matchPlayers.id, world.absent.id)))
      .resolves.toEqual([{ attendance: "no_show" }]);
    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id, playerId: world.absent.id, reporterId: voucher.user.id, now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(harness.db.select({ kind: events.kind, payload: events.payload })
      .from(events).where(and(
        eq(events.matchId, world.match.id),
        eq(events.kind, "attendance.vouch_undone"),
      ))).resolves.toEqual([expect.objectContaining({
        kind: "attendance.vouch_undone",
        payload: expect.objectContaining({ originalReporterId: voucher.user.id, byHost: true }),
      })]);
  });
  it('defaults an after-game vouch to the arranged arrival and keeps the submission timestamp separate', async () => {
    const f = await seedMatch();
    const planned = new Date(KICKOFF.getTime() + 30 * 60_000);
    await harness.db.update(matchPlayers).set({ arrangedArrivalAt: planned, firstCommittedAt: new Date(KICKOFF.getTime() - 60_000) }).where(eq(matchPlayers.id, f.absent.id));
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0])
      .toMatchObject({ checkedInAt: planned, attendance: 'present' });
    const [event] = await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'attendance.vouched')));
    expect(event).toMatchObject({ createdAt: NOW, payload: { arrivedAt: planned.toISOString(), reporterId: f.host.id } });
  });

  it('caps the default planned arrival at now when the player arrived early', async () => {
    const f = await seedMatch(), now = new Date(KICKOFF.getTime() + 10 * 60_000);
    await harness.db.update(matchPlayers).set({ arrangedArrivalAt: new Date(KICKOFF.getTime() + 30 * 60_000) }).where(eq(matchPlayers.id, f.absent.id));
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]).toMatchObject({ checkedInAt: now, attendance: 'present' });
  });

  it('corrects a vouched time and attendance without altering the voucher, and refuses closed review', async () => {
    const f = await seedMatch();
    const late = new Date(KICKOFF.getTime() + 50 * 60_000);
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, arrivedAt: late, now: NOW });
    await correctVouchedArrival(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, arrivedAt: KICKOFF, now: NOW });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]).toMatchObject({ checkedInAt: KICKOFF, attendance: 'present' });
    const [audit] = await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'attendance.vouch_time_corrected')));
    expect(audit?.payload).toMatchObject({ previousArrivedAt: late.toISOString(), arrivedAt: KICKOFF.toISOString(), reporterId: f.host.id });
    const detail = await createMatchService(harness.db).get(f.match.id, f.host.id);
    expect(detail.players.find(row => row.id === f.absent.id)).toMatchObject({ canCorrectVouchAttendance: true });
    await harness.db.update(matches).set({ ratingsRevealedAt: NOW, status: 'settled' }).where(eq(matches.id, f.match.id));
    await expect(correctVouchedArrival(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, arrivedAt: late, now: NOW }))
      .rejects.toMatchObject({ code: 'rsvp_closed' });
  });

  it.each([-61, 81, 121])('rejects an explicit out-of-bounds arrival at kickoff %+d minutes', async minutes => {
    const f = await seedMatch();
    await expect(vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id,
      arrivedAt: new Date(KICKOFF.getTime() + minutes * 60_000), now: NOW })).rejects.toMatchObject({ code: 'validation_failed' });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, f.absent.id)))[0]?.checkedInAt).toBeNull();
  });

  it('never edits a self check-in and refuses a teammate who is not a controller', async () => {
    const f = await seedMatch();
    const [hostRow] = await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id)));
    await expect(correctVouchedArrival(harness.db, { matchId: f.match.id, playerId: hostRow!.id, reporterId: f.host.id, arrivedAt: KICKOFF, now: NOW }))
      .rejects.toMatchObject({ code: 'forbidden' });
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.host.id, now: NOW });
    await expect(correctVouchedArrival(harness.db, { matchId: f.match.id, playerId: f.absent.id, reporterId: f.player.id, arrivedAt: KICKOFF, now: NOW }))
      .rejects.toMatchObject({ code: 'forbidden' });
  });

  it('lets a controller correct an accountless vouched arrival and exposes that action in the match detail', async () => {
    const f = await seedMatch();
    const [guest] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, guestName: 'Guest player',
      source: 'web_guest', isVerified: true, rsvp: 'in', attendance: 'unknown' }).returning();
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: guest!.id, reporterId: f.host.id, now: NOW });
    const detail = await createMatchService(harness.db).get(f.match.id, f.host.id);
    expect(detail.players.find(row => row.id === guest!.id)).toMatchObject({ canCorrectVouchAttendance: true });
    await correctVouchedArrival(harness.db, { matchId: f.match.id, playerId: guest!.id, reporterId: f.host.id,
      arrivedAt: new Date(KICKOFF.getTime() + 10 * 60_000), now: NOW });
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, guest!.id)))[0]?.checkedInAt)
      .toEqual(new Date(KICKOFF.getTime() + 10 * 60_000));
  });

});
