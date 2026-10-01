import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { setRsvp } from "./rsvp";
import { generateLineup, saveLineup } from "../lineup/service";

describe("RSVP squad authorization against a real database", () => {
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
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed user");
    return user;
  }

  async function seedMatch() {
    const host = await seedUser("Host");
    const member = await seedUser("Member");
    const secondMember = await seedUser("SecondMember");
    const thirdMember = await seedUser("ThirdMember");
    const outsider = await seedUser("Outsider");
    const [squad] = await harness.db.insert(squads).values({
      name: "Mandem",
      normalizedHandle: `mandem-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!squad) throw new Error("failed to seed squad");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: host.id },
      { squadId: squad.id, userId: member.id },
      { squadId: squad.id, userId: secondMember.id },
      { squadId: squad.id, userId: thirdMember.id },
    ]);
    const [venue] = await harness.db.insert(venues).values({
      name: "Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!venue) throw new Error("failed to seed venue");
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60_000),
      durationMin: 90,
      minPlayers: 5,
      status: "filling",
      teamMode: "none",
    }).returning();
    if (!match) throw new Error("failed to seed match");
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: host.id, rsvp: "in", source: "app", isVerified: true,
    });
    return { host, member, secondMember, thirdMember, outsider, squad, match };
  }

  it("lets a current squad member make a new RSVP", async () => {
    const { member, match } = await seedMatch();

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const rows = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(rows).toHaveLength(1);
  });

  it("keeps an ordinary overflow RSVP confirmed instead of waitlisting it", async () => {
    const { member, match } = await seedMatch();
    await harness.db.update(matches).set({ maxPlayers: 1 }).where(eq(matches.id, match.id));

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.rsvp).toBe("in");
  });

  it("benches the fourth off-app confirmation at max three, then moves them up after a starter drops", async () => {
    const { member, secondMember, thirdMember, match } = await seedMatch();
    await harness.db.update(matches).set({
      maxPlayers: 3,
      opponentName: "Northside FC",
      teamMode: "auto",
    })
      .where(eq(matches.id, match.id));

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });
    await setRsvp(harness.db, { matchId: match.id, userId: secondMember.id, requested: "in" });
    await setRsvp(harness.db, { matchId: match.id, userId: thirdMember.id, requested: "in" });

    const [benched] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, thirdMember.id),
    ));
    expect(benched).toMatchObject({ rsvp: "in", team: null, lineupPosition: null });

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "out" });

    const [movedUp] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, thirdMember.id),
    ));
    expect(movedUp).toMatchObject({ rsvp: "in", team: "a" });
    expect(movedUp?.lineupPosition).not.toBeNull();
  });

  it("absorbs legacy waitlist rows into the bench on the next ordinary roster write", async () => {
    const { host, member, match } = await seedMatch();
    await harness.db.update(matches).set({ opponentName: "Northside FC" })
      .where(eq(matches.id, match.id));
    const originalOrder = new Date("2026-08-01T12:00:00.000Z");
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, rsvp: "waitlist", rsvpAt: originalOrder,
      source: "app", isVerified: true,
    });

    await setRsvp(harness.db, { matchId: match.id, userId: host.id, requested: "conditional" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row).toMatchObject({ rsvp: "in", rsvpAt: originalOrder });
  });

  it("absorbs a squad match's legacy waitlist into its persisted side without changing order", async () => {
    const { host, member, squad, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Legacy Visitors",
      normalizedHandle: `legacy-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
    }).returning();
    if (!away) throw new Error("failed to seed away squad");
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
    await harness.db.update(matches).set({ awaySquadId: away.id, awaySquadAcceptedAt: new Date(), maxPlayers: 2 })
      .where(eq(matches.id, match.id));
    await harness.db.update(matchPlayers).set({ squadId: squad.id }).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, host.id),
    ));
    const originalOrder = new Date("2026-08-01T12:00:00.000Z");
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, squadId: away.id, rsvp: "waitlist", rsvpAt: originalOrder,
      source: "app", isVerified: true,
    });

    await setRsvp(harness.db, { matchId: match.id, userId: host.id, requested: "conditional" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row).toMatchObject({ squadId: away.id, rsvp: "in", rsvpAt: originalOrder });
  });

  it("grows an unlocked ordinary lineup when another player joins", async () => {
    const { host, member, match } = await seedMatch();
    await generateLineup(harness.db, {
      matchId: match.id,
      hostId: host.id,
      input: { expectedRevision: 0 },
    }, null);

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const [saved] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    const assigned = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    expect(saved).toMatchObject({ lockedAt: null, lineupRevision: 2 });
    expect(assigned.filter((player) => player.team !== null && player.lineupPosition !== null))
      .toHaveLength(2);
    expect(assigned.find((player) => player.userId === member.id)?.team).not.toBeNull();
  });

  it("starts an auto lineup with the first confirmation and refills it after the second and third", async () => {
    const { host, member, secondMember, match } = await seedMatch();
    await harness.db.update(matches).set({ teamMode: "auto" }).where(eq(matches.id, match.id));

    for (const [index, userId] of [host.id, member.id, secondMember.id].entries()) {
      await setRsvp(harness.db, { matchId: match.id, userId, requested: "in" });
      const [saved] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      const roster = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
      expect(saved).toMatchObject({ lockedAt: null, lineupRevision: index + 1 });
      expect(roster.filter((player) => player.team !== null && player.lineupPosition !== null))
        .toHaveLength(index + 1);
    }
  });

  it("grows a hand-arranged lineup and keeps the placed starter", async () => {
    const { host, member, match } = await seedMatch();
    await generateLineup(harness.db, {
      matchId: match.id,
      hostId: host.id,
      input: { expectedRevision: 0 },
    }, null);
    const before = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    const assignments = before.flatMap((player) =>
      player.team && player.lineupPosition && player.lineupOrdinal !== null
        ? [{
            playerId: player.id,
            team: player.team,
            slot: { position: player.lineupPosition, ordinal: player.lineupOrdinal },
          }]
        : []);
    await saveLineup(harness.db, {
      matchId: match.id,
      hostId: host.id,
      input: { expectedRevision: 1, assignments },
    }, null);

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const [saved] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    const [joined] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(saved?.lineupRevision).toBe(3);
    expect(joined?.team).not.toBeNull();
    const [keptHost] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, host.id),
    ));
    expect(keptHost).toMatchObject({
      team: assignments[0]?.team,
      lineupPosition: assignments[0]?.slot.position,
      lineupOrdinal: assignments[0]?.slot.ordinal,
    });
  });

  it("does not let a non-member turn a leaked match id into roster access", async () => {
    const { outsider, match } = await seedMatch();

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: outsider.id, requested: "in",
    })).rejects.toMatchObject({ code: "not_found" });

    const rows = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, outsider.id),
    ));
    expect(rows).toHaveLength(0);
  });

  it("still lets a former member manage an RSVP that already exists", async () => {
    const { member, squad, match } = await seedMatch();
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, rsvp: "in", source: "app", isVerified: true,
    });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "out" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.rsvp).toBe("out");
  });

  it("does not let a former member turn an old out row into a new commitment", async () => {
    const { member, squad, match } = await seedMatch();
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, rsvp: "out", source: "app", isVerified: true,
    });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: member.id, requested: "in",
    })).rejects.toMatchObject({ code: "not_found" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.rsvp).toBe("out");
  });

  it("infers an accepted away member's only side and persists it", async () => {
    const { member, squad, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Visitors",
      normalizedHandle: `visitors-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
    }).returning();
    if (!away) throw new Error("failed to seed away squad");
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.squadId).toBe(away.id);
  });

  it("requires an accepted dual member to choose a side", async () => {
    const { member, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Dual Visitors",
      normalizedHandle: `dual-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
    }).returning();
    if (!away) throw new Error("failed to seed away squad");
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: member.id, requested: "in",
    })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: member.id, requested: "in", squadId: away.id,
    })).resolves.toMatchObject({ rsvp: "in" });
  });

  it("does not let an away-only member join while the invitation is pending", async () => {
    const { member, squad, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Pending Visitors",
      normalizedHandle: `pending-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
    }).returning();
    if (!away) throw new Error("failed to seed away squad");
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
    await harness.db.update(matches).set({ awaySquadId: away.id })
      .where(eq(matches.id, match.id));

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: member.id, requested: "in", squadId: away.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("never transfers the home host record to an away-side player", async () => {
    const { host, member, squad, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Host Boundary Visitors",
      normalizedHandle: `host-boundary-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
    }).returning();
    if (!away) throw new Error("failed to seed away squad");
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));
    await harness.db.insert(squadMembers).values({ squadId: away.id, userId: member.id });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));
    await harness.db.update(matchPlayers).set({ squadId: squad.id }).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, host.id),
    ));
    await harness.db.insert(matchPlayers).values({
      matchId: match.id,
      userId: member.id,
      squadId: away.id,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });

    const outcome = await setRsvp(harness.db, {
      matchId: match.id,
      userId: host.id,
      requested: "out",
      transferNomineeId: member.id,
    });
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));

    expect(outcome.hostTransferredTo).toBeNull();
    expect(stored?.hostId).toBe(host.id);
  });
});
