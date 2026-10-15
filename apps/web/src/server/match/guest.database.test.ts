import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matchRoles, matches, profiles, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { approveGuest, getPublicMatch, rejectGuest, tapInAsGuest } from "./guest";
import { addPlayer } from "./add-player";
import { createMatchService } from "./service";
import { vouchAttendance } from "./attendance";

describe("guest request truthfulness against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedMatch() {
    const [host] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Host Account Name",
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    await harness.db.insert(profiles).values({ userId: host!.id, displayName: "Host Display Name" });
    const [squad] = await harness.db.insert(squads).values({
      name: "Guest Flow Squad",
      normalizedHandle: `guest-flow-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host!.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: squad!.id, userId: host!.id });
    const [venue] = await harness.db.insert(venues).values({
      name: "Guest Flow Field",
      area: "Test",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: `guest-${crypto.randomUUID().slice(0, 10)}`,
      squadId: squad!.id,
      hostId: host!.id,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      minPlayers: 6,
      maxPlayers: 14,
      status: "filling",
    }).returning();
    return { host: host!, squad: squad!, match: match! };
  }

  async function addMemberToMatch(
    matchId: string,
    name: string,
    visibility: "public" | "private",
  ) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed public-match member");
    await harness.db.insert(profiles).values({
      userId: user.id,
      displayName: name,
      nickname: "Ace",
      snapHandle: "secret-snap",
      visibility,
    });
    await harness.db.insert(matchPlayers).values({ matchId, userId: user.id, rsvp: "in" });
    return user;
  }

  it("publishes the rating deadline only during the open post-match window", async () => {
    const { match } = await seedMatch();
    const now = new Date();
    const deadline = new Date(now.getTime() + 60 * 60_000);
    const read = () => getPublicMatch(harness.db, match.slug);
    await harness.db.update(matches).set({ ratingsRevealAt: deadline }).where(eq(matches.id, match.id));
    expect((await read()).ratingsOpenUntil).toBeNull();
    await harness.db.update(matches).set({ endedAt: new Date(now.getTime() - 30 * 60_000) }).where(eq(matches.id, match.id));
    expect((await read()).ratingsOpenUntil).toBe(deadline.toISOString());
    await harness.db.update(matches).set({ ratingsRevealedAt: now }).where(eq(matches.id, match.id));
    expect((await read()).ratingsOpenUntil).toBeNull();
    await harness.db.update(matches).set({ ratingsRevealedAt: null, ratingsRevealAt: now }).where(eq(matches.id, match.id));
    expect((await read()).ratingsOpenUntil).toBeNull();
  });

  it.each([false, true])("publishes only played rows after full time (settled: %s)", async settled => {
    const { host, match } = await seedMatch();
    const endedAt = new Date(Date.now() - 30 * 60_000);
    await harness.db.update(matches).set({
      kickoffAt: new Date(Date.now() - 60 * 60_000), durationMin: 90,
      endedAt, status: "locked",
    }).where(eq(matches.id, match.id));
    await harness.db.insert(matchPlayers).values([
      { matchId: match.id, guestName: "Present", source: "host_added", rsvp: "in", isVerified: true, attendance: "present" },
      { matchId: match.id, guestName: "Late", source: "host_added", rsvp: "out", isVerified: true, attendance: "late" },
      { matchId: match.id, guestName: "Vouched", source: "host_added", rsvp: "in", isVerified: true, attendance: "no_show" },
      { matchId: match.id, guestName: "Grace check-in", source: "web_guest", rsvp: "in", isVerified: false,
        checkedInAt: new Date(endedAt.getTime() + 19 * 60_000) },
      { matchId: match.id, guestName: "No show", source: "host_added", rsvp: "in", isVerified: true, attendance: "no_show" },
      { matchId: match.id, guestName: "Unknown", source: "host_added", rsvp: "in", isVerified: true },
      { matchId: match.id, guestName: "After close", source: "web_guest", rsvp: "in", isVerified: true,
        checkedInAt: new Date(endedAt.getTime() + 20 * 60_000) },
      { matchId: match.id, guestName: "Pending", source: "web_guest", rsvp: "in", isVerified: false },
    ]);
    const [vouched] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.guestName, "Vouched"),
    ));
    await vouchAttendance(harness.db, { matchId: match.id, playerId: vouched!.id, reporterId: host.id });
    if (settled) await harness.db.update(matches).set({ ratingsRevealedAt: new Date() }).where(eq(matches.id, match.id));

    const payload = await getPublicMatch(harness.db, match.slug);
    expect(payload.status).toBe(settled ? "settled" : "completed");
    expect(payload.rosterKind).toBe("played");
    expect(payload.players.map(player => player.displayName).sort())
      .toEqual(["Grace check-in", "Late", "Present", "Vouched"]);
    expect(payload.counts).toMatchObject({ confirmed: 4, guestsPending: 0, expectedTurnout: null });
    expect(JSON.stringify(payload)).not.toContain("no_show");
  });

  it("falls back to confirmed without publishing known absentees or pending guests", async () => {
    const { match } = await seedMatch();
    await harness.db.update(matches).set({
      endedAt: new Date(Date.now() - 60_000), kickoffAt: new Date(Date.now() - 60 * 60_000),
    }).where(eq(matches.id, match.id));
    await harness.db.insert(matchPlayers).values([
      { matchId: match.id, guestName: "Confirmed", source: "host_added", rsvp: "in", isVerified: true },
      { matchId: match.id, guestName: "Absent", source: "host_added", rsvp: "in", isVerified: true, attendance: "no_show" },
      { matchId: match.id, guestName: "Pending", source: "web_guest", rsvp: "in", isVerified: false },
    ]);
    const payload = await getPublicMatch(harness.db, match.slug);
    expect(payload.rosterKind).toBe("confirmed");
    expect(payload.players.map(player => player.displayName)).toEqual(["Confirmed"]);
  });

  it.each(["off-app", "squad"] as const)("names both sides of a final %s result", async kind => {
    const { match, squad, host } = await seedMatch();
    const [away] = kind === "squad" ? await harness.db.insert(squads).values({
      name: "Riverside FC", normalizedHandle: `riverside-${crypto.randomUUID().slice(0, 8)}`, createdBy: host.id,
    }).returning() : [];
    await harness.db.update(matches).set({
      kickoffAt: new Date(Date.now() - 60 * 60_000), endedAt: new Date(Date.now() - 30 * 60_000),
      opponentName: kind === "off-app" ? "Caucasian Invasion" : null,
      awaySquadId: away?.id ?? null, awaySquadAcceptedAt: away ? new Date() : null,
      resultRevision: 1, resultOutcome: "home_win", resultHomeScore: 3, resultAwayScore: 1,
      resultReportedAt: new Date(), resultChallengeClosesAt: new Date(Date.now() - 1_000),
    }).where(eq(matches.id, match.id));
    expect((await getPublicMatch(harness.db, match.slug)).result).toMatchObject({
      homeName: squad.name, awayName: kind === "off-app" ? "Caucasian Invasion" : "Riverside FC",
      homeScore: 3, awayScore: 1,
    });
  });

  it("preserves the entered tap-in name through the authenticated match read", async () => {
    const { host, match } = await seedMatch();

    const publicMatch = await tapInAsGuest(harness.db, match.slug, {
      name: "  Device Guest Name  ",
      jerseyNo: 11,
      preferredPosition: "fwd",
    });
    const detail = await createMatchService(harness.db).get(match.id, host.id);
    const guest = detail.players.find((player) => player.source === "web_guest");

    expect(guest).toMatchObject({
      displayName: "Device Guest Name",
      isVerified: false,
      userId: null,
      jerseyNo: 11,
      preferredPositions: ["fwd"],
    });
    expect(publicMatch.players.find((player) => player.displayName === "Device Guest Name"))
      .toMatchObject({ jerseyNo: 11, preferredPosition: "fwd" });
    expect(detail.counts.guestsPending).toBe(1);
  });

  it("keeps name as the only required field and stores absent metadata as null", async () => {
    const { match } = await seedMatch();
    await tapInAsGuest(harness.db, match.slug, { name: "Name Only Guest" });

    const [row] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, match.id));
    expect(row).toMatchObject({
      guestName: "Name Only Guest",
      guestSnap: null,
      guestJerseyNo: null,
      guestPreferredPosition: null,
    });
  });

  it("lets the host reject only the pending request and records the decision", async () => {
    const { host, match } = await seedMatch();
    await tapInAsGuest(harness.db, match.slug, {
      name: "Declined Guest",
      snapHandle: "declinedguest",
    });
    const [guest] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "web_guest"),
    ));
    if (!guest) throw new Error("Tap-in did not create a guest row");

    await rejectGuest(harness.db, { matchId: match.id, playerId: guest.id, hostId: host.id });

    const [remaining] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, guest.id));
    const recorded = await harness.db.select().from(events).where(eq(events.matchId, match.id));
    expect(remaining).toBeUndefined();
    expect(recorded.map((event) => event.kind)).toContain("guest.rejected");
  });

  it("lets active owners and managers decide off-app guests, but not members or outsiders", async () => {
    const { host, squad, match } = await seedMatch();
    await harness.db.update(matches).set({ opponentName: "Northside FC" })
      .where(eq(matches.id, match.id));
    const owner = await addMemberToMatch(match.id, "Squad Owner", "public");
    const manager = await addMemberToMatch(match.id, "Squad Manager", "public");
    const member = await addMemberToMatch(match.id, "Ordinary Member", "public");
    const outsider = await addMemberToMatch(match.id, "Other Squad", "public");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: owner.id, role: "owner" },
      { squadId: squad.id, userId: manager.id, role: "manager" },
      { squadId: squad.id, userId: member.id, role: "member" },
    ]);

    await tapInAsGuest(harness.db, match.slug, { name: "Manager Approval" });
    await tapInAsGuest(harness.db, match.slug, { name: "Owner Rejection" });
    await tapInAsGuest(harness.db, match.slug, { name: "Protected Request" });
    const pending = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "web_guest"),
    ));
    const approval = pending.find((player) => player.guestName === "Manager Approval");
    const rejection = pending.find((player) => player.guestName === "Owner Rejection");
    const protectedRequest = pending.find((player) => player.guestName === "Protected Request");
    if (!approval || !rejection || !protectedRequest) throw new Error("failed to seed permission guests");

    for (const actor of [host, owner, manager]) {
      const detail = await createMatchService(harness.db).get(match.id, actor.id);
      expect(detail.viewer.canManageGuests).toBe(true);
      expect(detail.players).toContainEqual(expect.objectContaining({ id: protectedRequest.id }));
    }
    for (const actor of [member, outsider]) {
      const detail = await createMatchService(harness.db).get(match.id, actor.id);
      expect(detail.viewer.canManageGuests).toBe(false);
      expect(detail.players.some((player) => player.id === protectedRequest.id)).toBe(false);
      await expect(approveGuest(harness.db, {
        matchId: match.id, playerId: protectedRequest.id, hostId: actor.id,
      })).rejects.toMatchObject({ code: "forbidden" });
      await expect(rejectGuest(harness.db, {
        matchId: match.id, playerId: protectedRequest.id, hostId: actor.id,
      })).rejects.toMatchObject({ code: "forbidden" });
    }

    await approveGuest(harness.db, {
      matchId: match.id, playerId: approval.id, hostId: manager.id,
    });
    await rejectGuest(harness.db, {
      matchId: match.id, playerId: rejection.id, hostId: owner.id,
    });

    const [approved] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, approval.id));
    const [rejected] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, rejection.id));
    expect(approved?.isVerified).toBe(true);
    expect(rejected).toBeUndefined();
    expect(await harness.db.select({ kind: events.kind, userId: events.userId }).from(events)
      .where(eq(events.matchId, match.id))).toEqual(expect.arrayContaining([
      { kind: "guest.approved", userId: manager.id },
      { kind: "guest.rejected", userId: owner.id },
    ]));
  });

  it("shows a private member's first name without Snapchat to strangers and unrelated users", async () => {
    const { match } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    await harness.db.insert(matchRoles).values({
      matchId: match.id,
      kind: "ball",
      isRequired: false,
      claimedBy: member.id,
    });
    const [unrelated] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Unrelated",
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!unrelated) throw new Error("failed to seed unrelated viewer");
    await harness.db.insert(profiles).values({ userId: unrelated.id, displayName: "Unrelated" });

    for (const viewerId of [null, unrelated.id]) {
      const row = (await getPublicMatch(harness.db, match.slug, viewerId)).players
        .find((player) => player.displayName === "Private");
      expect(row).toMatchObject({ displayName: "Private", snapHandle: null });
      expect(row?.displayName).not.toBe("Ace");
      expect((await getPublicMatch(harness.db, match.slug, viewerId)).roles[0]?.claimedByName)
        .toBe("Private");
    }
    expect(member.id).toBeDefined();
  });

  it("shows a private member's full football identity to an active squadmate", async () => {
    const { match, squad } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    const squadmate = await addMemberToMatch(match.id, "Squad Mate", "public");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: member.id },
      { squadId: squad.id, userId: squadmate.id },
    ]);
    await harness.db.insert(matchRoles).values({
      matchId: match.id,
      kind: "ball",
      isRequired: false,
      claimedBy: member.id,
    });

    const row = (await getPublicMatch(harness.db, match.slug, squadmate.id)).players
      .find((player) => player.snapHandle === "secret-snap");
    expect(row).toMatchObject({ displayName: "Ace", snapHandle: "secret-snap" });
    expect((await getPublicMatch(harness.db, match.slug, squadmate.id)).roles[0]?.claimedByName)
      .toBe("Ace");
  });

  it("keeps a public member's full identity visible to a stranger", async () => {
    const { match } = await seedMatch();
    await addMemberToMatch(match.id, "Public Person", "public");

    const row = (await getPublicMatch(harness.db, match.slug)).players
      .find((player) => player.snapHandle === "secret-snap");
    expect(row).toMatchObject({ displayName: "Ace", snapHandle: "secret-snap" });
  });

  it("does not let an archived shared squad reveal a private match identity", async () => {
    const { match } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    const viewer = await addMemberToMatch(match.id, "Former Mate", "public");
    const [archived] = await harness.db.insert(squads).values({
      name: "Old Squad",
      normalizedHandle: `old-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
      archivedAt: new Date(),
    }).returning();
    if (!archived) throw new Error("failed to seed archived squad");
    await harness.db.insert(squadMembers).values([
      { squadId: archived.id, userId: member.id },
      { squadId: archived.id, userId: viewer.id },
    ]);

    const row = (await getPublicMatch(harness.db, match.slug, viewer.id)).players
      .find((player) => player.displayName === "Private");
    expect(row).toMatchObject({ displayName: "Private", snapHandle: null });
  });

  it("infers home for a pending guest request", async () => {
    const { match, squad } = await seedMatch();
    const awayOwner = await addMemberToMatch(match.id, "Away Owner", "public");
    const [away] = await harness.db.insert(squads).values({
      name: "Pending Away",
      normalizedHandle: `pending-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("failed to seed pending away squad");
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: awayOwner.id, role: "owner",
    });
    await harness.db.update(matches).set({ awaySquadId: away.id }).where(eq(matches.id, match.id));

    await expect(tapInAsGuest(harness.db, match.slug, {
      name: "Rejected Away Guest",
      squadId: away.id,
    })).rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "web_guest"),
    ))).toHaveLength(0);

    await tapInAsGuest(harness.db, match.slug, { name: "Pending Home Guest" });

    const [guest] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, match.id));
    expect(guest?.squadId).toBe(squad.id);
  });

  it("requires an explicit accepted side and scopes approval to that side's controller", async () => {
    const { host, match } = await seedMatch();
    const awayOwner = await addMemberToMatch(match.id, "Away Controller", "public");
    const [away] = await harness.db.insert(squads).values({
      name: "Accepted Away",
      normalizedHandle: `accepted-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("failed to seed accepted away squad");
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: awayOwner.id, role: "owner",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));

    await expect(tapInAsGuest(harness.db, match.slug, { name: "Ambiguous Guest" }))
      .rejects.toMatchObject({ code: "validation_failed" });
    await tapInAsGuest(harness.db, match.slug, {
      name: "Away Guest",
      squadId: away.id,
    });
    await tapInAsGuest(harness.db, match.slug, {
      name: "Home Guest",
      squadId: match.squadId,
    });
    const [guest] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "web_guest"),
      eq(matchPlayers.guestName, "Away Guest"),
    ));
    if (!guest) throw new Error("failed to seed away guest");
    expect(guest.squadId).toBe(away.id);
    const homeDetail = await createMatchService(harness.db).get(match.id, host.id);
    const awayDetail = await createMatchService(harness.db).get(match.id, awayOwner.id);
    expect(homeDetail.viewer.canManageGuests).toBe(true);
    expect(awayDetail.viewer.canManageGuests).toBe(true);
    expect(homeDetail.players.some((player) => player.id === guest.id)).toBe(false);
    expect(homeDetail.players.some((player) => player.displayName === "Home Guest")).toBe(true);
    expect(homeDetail.counts.guestsPending).toBe(1);
    expect(awayDetail.players.some((player) => player.id === guest.id)).toBe(true);
    expect(awayDetail.players.some((player) => player.displayName === "Home Guest")).toBe(false);
    expect(awayDetail.counts.guestsPending).toBe(1);

    await expect(approveGuest(harness.db, {
      matchId: match.id, playerId: guest.id, hostId: host.id,
    })).rejects.toMatchObject({ code: "not_found" });
    await expect(approveGuest(harness.db, {
      matchId: match.id, playerId: guest.id, hostId: awayOwner.id,
    })).resolves.toBeUndefined();
    const [approved] = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, guest.id));
    expect(approved).toMatchObject({ isVerified: true, squadId: away.id });
  });

  it("lets the away controller add a confirmed number-only player on its inferred side", async () => {
    const { match } = await seedMatch();
    const awayOwner = await addMemberToMatch(match.id, "Away Add Controller", "public");
    const [away] = await harness.db.insert(squads).values({
      name: "Add Visitors",
      normalizedHandle: `add-away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayOwner.id,
    }).returning();
    if (!away) throw new Error("failed to seed add-player away squad");
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: awayOwner.id, role: "owner",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));

    const before = await createMatchService(harness.db).get(match.id, awayOwner.id);
    await addPlayer(harness.db, {
      matchId: match.id,
      hostId: awayOwner.id,
      jerseyNo: 27,
      preferredPosition: "fwd",
    });

    const [added] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "host_added"),
      eq(matchPlayers.guestJerseyNo, 27),
    ));
    expect(added).toMatchObject({
      guestName: null,
      guestJerseyNo: 27,
      guestPreferredPosition: "fwd",
      squadId: away.id,
      isVerified: true,
      rsvp: "in",
    });
    const after = await createMatchService(harness.db).get(match.id, awayOwner.id);
    expect(after.counts.confirmed).toBe(before.counts.confirmed + 1);
    expect(after.players.find((player) => player.id === added?.id)).toMatchObject({
      displayName: "#27",
      jerseyNo: 27,
      preferredPositions: ["fwd"],
    });
    expect((await getPublicMatch(harness.db, match.slug, awayOwner.id)).players)
      .toContainEqual(expect.objectContaining({ displayName: "#27", jerseyNo: 27 }));
  });

  it("enforces identity, jersey bounds, and named moderation at the service boundary", async () => {
    const { host, match } = await seedMatch();
    const base = { matchId: match.id, hostId: host.id };

    await expect(addPlayer(harness.db, base as never)).rejects.toMatchObject({ code: "validation_failed" });
    await expect(addPlayer(harness.db, { ...base, jerseyNo: 0 } as never))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(addPlayer(harness.db, { ...base, jerseyNo: 100 } as never))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(addPlayer(harness.db, { ...base, name: "sh1t club", jerseyNo: 27 }))
      .rejects.toMatchObject({ code: "validation_failed" });

    expect(await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "host_added"),
    ))).toHaveLength(0);
  });

  it("requires a dual controller to choose the add-player side", async () => {
    const { host, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Dual Control Away",
      normalizedHandle: `dual-control-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!away) throw new Error("failed to seed dual-control away squad");
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: host.id, role: "manager",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));

    await expect(addPlayer(harness.db, {
      matchId: match.id, hostId: host.id, name: "Ambiguous Friend",
    })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(addPlayer(harness.db, {
      matchId: match.id,
      hostId: host.id,
      name: "Chosen Away Friend",
      squadId: away.id,
    })).resolves.toBeUndefined();
    const [added] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "host_added"),
    ));
    expect(added?.squadId).toBe(away.id);
  });

  it("lets a dual controller discover and decide pending guests on either side", async () => {
    const { host, match } = await seedMatch();
    const [away] = await harness.db.insert(squads).values({
      name: "Dual Guest Away",
      normalizedHandle: `dual-guest-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!away) throw new Error("failed to seed dual guest squad");
    await harness.db.insert(squadMembers).values({
      squadId: away.id, userId: host.id, role: "owner",
    });
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(),
    }).where(eq(matches.id, match.id));
    await tapInAsGuest(harness.db, match.slug, { name: "Dual Home Guest", squadId: match.squadId });
    await tapInAsGuest(harness.db, match.slug, { name: "Dual Away Guest", squadId: away.id });
    const pending = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.source, "web_guest"),
    ));
    const homeGuest = pending.find((player) => player.squadId === match.squadId);
    const awayGuest = pending.find((player) => player.squadId === away.id);
    if (!homeGuest || !awayGuest) throw new Error("failed to seed both pending sides");

    expect((await createMatchService(harness.db).get(match.id, host.id)).counts.guestsPending).toBe(2);
    await approveGuest(harness.db, { matchId: match.id, playerId: awayGuest.id, hostId: host.id });
    await rejectGuest(harness.db, { matchId: match.id, playerId: homeGuest.id, hostId: host.id });

    const [approvedAway] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, awayGuest.id));
    const [rejectedHome] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, homeGuest.id));
    expect(approvedAway).toMatchObject({ isVerified: true, squadId: away.id });
    expect(rejectedHome).toBeUndefined();
  });
});
