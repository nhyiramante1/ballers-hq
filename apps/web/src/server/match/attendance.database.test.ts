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
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { submitRating } from "../rating/service";
import { adjudicateNoShows, undoAttendanceVouch, vouchAttendance } from "./attendance";
import { createMatchService } from "./service";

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
});
