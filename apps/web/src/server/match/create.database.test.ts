import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, profiles, squadMembers, squads, users, venues } from "@campus-ball/db";
import type { CreateMatchInput, CreateSquadMatchInput } from "@campus-ball/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../errors";
import { createMatchService } from "./service";
import { reportMatchResult } from "./result";
import { getPublicMatch } from "./guest";
import { cancelMatch } from "../qstash/service";
import { setRsvp } from "./rsvp";
import { addPlayer } from "./add-player";
import { removePlayer } from "./remove-player";

const notificationSpies = vi.hoisted(() => ({ invited: vi.fn(), declined: vi.fn() }));
vi.mock("../push/match-events", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../push/match-events")>();
  return {
    ...actual,
    notifySquadMatchInvited: async (...args: Parameters<typeof actual.notifySquadMatchInvited>) => {
      notificationSpies.invited(...args);
      return actual.notifySquadMatchInvited(...args);
    },
    notifySquadMatchDeclined: async (...args: Parameters<typeof actual.notifySquadMatchDeclined>) => {
      notificationSpies.declined(...args);
      return actual.notifySquadMatchDeclined(...args);
    },
  };
});

describe("multi-squad match creation against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    notificationSpies.invited.mockClear();
    notificationSpies.declined.mockClear();
    // Creation deliberately skips external scheduling outside production when no token exists.
    vi.stubEnv("QSTASH_TOKEN", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    return user;
  }

  async function seedSquad(createdBy: string, name: string, memberIds: string[], archived = false) {
    const [squad] = await harness.db.insert(squads).values({
      name,
      normalizedHandle: `${name.toLowerCase().replace(/\W/g, "-")}-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
      archivedAt: archived ? new Date("2026-08-19T12:00:00.000Z") : null,
    }).returning();
    if (!squad) throw new Error("Failed to seed squad");
    if (memberIds.length > 0) {
      await harness.db.insert(squadMembers).values(
        memberIds.map((userId) => ({ squadId: squad.id, userId })),
      );
    }
    return squad;
  }

  async function seedVenue() {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    if (!venue) throw new Error("Failed to seed venue");
    return venue;
  }

  function input(venueId: string, squadId?: string): CreateMatchInput {
    return {
      ...(squadId === undefined ? {} : { squadId }),
      venueId,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      durationMin: 90,
      minPlayers: 4,
      maxPlayers: 12,
      teamMode: "auto",
      requiredRoles: ["ball"],
      notes: null,
    };
  }

  async function expectCode(promise: Promise<unknown>, code: ApiError["code"]): Promise<void> {
    await expect(promise).rejects.toMatchObject({ code });
  }

  it("creates in the explicitly selected one of two joined squads", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Mandem Ballers", [host.id]);
    const selected = await seedSquad(host.id, "Monday 5v5s", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id, selected.id), host.id);

    // The seeded squad takes the column default, so this also pins that a squad created
        // without an offered zone is still readable rather than carrying an empty string.
        expect(created.squad).toEqual({
          id: selected.id,
          name: selected.name,
          crest: null,
          timezone: "America/Detroit",
        });
    const rows = await harness.db.select().from(matches);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ squadId: selected.id, lineupRevision: 1 });
    const [hostPlayer] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, created.id));
    expect(hostPlayer).toMatchObject({ team: "a", lineupPosition: "mid", lineupOrdinal: 1 });
  });

  it("creates and edits moderated ordinary titles and real-sentence notes", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    const squad = await seedSquad(host.id, "Home", [host.id]);
    const service = createMatchService(harness.db);

    const created = await service.create({
      ...input(venue.id, squad.id),
      title: "Class is out at six",
      notes: "Pass the bibs to Sam and bring cones.",
    }, host.id);
    expect(created).toMatchObject({
      title: "Class is out at six", notes: "Pass the bibs to Sam and bring cones.",
      organizerName: null,
    });

    const edited = await service.updateDetails(created.id, {
      title: "Friday under the lights",
      notes: "The assistant coach has the ball.",
    }, host.id);
    expect(edited).toMatchObject({
      title: "Friday under the lights", notes: "The assistant coach has the ball.",
    });
    await expectCode(service.updateDetails(created.id, {
      title: "Friday match", notes: "This is a shit plan",
    }, host.id), "validation_failed");
    expect((await service.get(created.id, host.id)).notes).toBe("The assistant coach has the ball.");
  });

  it("persists an off-app label while keeping ordinary-match permissions and home activity", async () => {
    const host = await seedUser("Host");
    const teammate = await seedUser("Teammate");
    const outside = await seedUser("Outside");
    const venue = await seedVenue();
    const home = await seedSquad(host.id, "Home", [host.id, teammate.id]);
    const service = createMatchService(harness.db);
    const created = await service.create({ ...input(venue.id, home.id), opponentName: "  Northside FC  " }, host.id);
    expect(created.opponentName).toBe("Northside FC");
    expect(created.awaySquad).toBeNull();
    expect(created.opponentResponse).toBeNull();
    // Off-app matches carry a result since 2026-10-14 (owner); before the final whistle it is unreported
    // and nobody can report it yet.
    expect(created.result?.status).toBe("unreported");
    expect(created.viewer.canReportResult).toBe(false);
    expect(created.teamMode).toBe("auto");
    expect(created.counts.confirmed).toBe(1);
    expect(created.roles).toHaveLength(1);
    await expect(reportMatchResult(harness.db, {
      matchId: created.id, actorId: host.id,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" },
    }, null)).rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, created.id), eq(events.kind, "match.result_reported")))).toHaveLength(0);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, created.id));
    expect(stored).toMatchObject({ opponentName: "Northside FC", awaySquadId: null, awayMinPlayers: null, resultRevision: 0 });
    expect((await service.list(host.id)).find(row => row.id === created.id)?.opponentName).toBe("Northside FC");
    const memberView = await service.get(created.id, teammate.id);
    expect(memberView.opponentName).toBe("Northside FC");
    expect(memberView.viewer.canReportResult).toBe(false);
    await expectCode(service.get(created.id, outside.id), "not_found");
    expect(notificationSpies.invited).not.toHaveBeenCalled();
    const realAway = await seedSquad(outside.id, "Away", [outside.id]);
    await expect(harness.db.update(matches).set({ awaySquadId: realAway.id }).where(eq(matches.id, created.id)))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it.each(["x", "x".repeat(61), "north\nside", "f u c k"])("refuses an invalid off-app label before writing: %s", async opponentName => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    const home = await seedSquad(host.id, "Home", [host.id]);
    await expectCode(createMatchService(harness.db).create({ ...input(venue.id, home.id), opponentName }, host.id), "validation_failed");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
    expect(await harness.db.select().from(events)).toHaveLength(0);
  });

  it("keeps the one-squad fallback for the existing create screens", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    const onlySquad = await seedSquad(host.id, "Only Squad", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id), host.id);

    expect(created.squad.id).toBe(onlySquad.id);
  });

  it("ignores an archived membership when resolving the one active squad", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Archived Squad", [host.id], true);
    const activeSquad = await seedSquad(host.id, "Active Squad", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id), host.id);

    expect(created.squad.id).toBe(activeSquad.id);
  });

  it("refuses an omitted squad when every membership is archived", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Archived Squad", [host.id], true);

    await expectCode(createMatchService(harness.db).create(input(venue.id), host.id),
      "not_a_squad_member");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
  });

  it("refuses to guess when the host belongs to multiple active squads", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "First Squad", [host.id]);
    await seedSquad(host.id, "Second Squad", [host.id]);

    await expectCode(createMatchService(harness.db).create(input(venue.id), host.id), "validation_failed");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
    expect(await harness.db.select().from(matchPlayers)).toHaveLength(0);
    expect(await harness.db.select().from(events)).toHaveLength(0);
  });

  it.each([
    ["unknown", "squad_not_found"],
    ["archived", "squad_archived"],
    ["not joined", "not_a_squad_member"],
  ] as const)("refuses an explicitly selected %s squad without partial writes", async (kind, code) => {
    const host = await seedUser("Host");
    const other = await seedUser("Other");
    const venue = await seedVenue();
    let squadId = crypto.randomUUID();
    if (kind === "archived") {
      squadId = (await seedSquad(host.id, "Archived Squad", [host.id], true)).id;
    } else if (kind === "not joined") {
      squadId = (await seedSquad(other.id, "Other Squad", [other.id])).id;
    }

    await expectCode(createMatchService(harness.db).create(input(venue.id, squadId), host.id), code);
    expect(await harness.db.select().from(matches)).toHaveLength(0);
    expect(await harness.db.select().from(matchPlayers)).toHaveLength(0);
    expect(await harness.db.select().from(events)).toHaveLength(0);
  });

  function squadInput(
    venueId: string,
    homeSquadId: string,
    awaySquadId: string,
  ): CreateSquadMatchInput {
    return {
      venueId,
      homeSquadId,
      awaySquadId,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      durationMin: 90,
      homeMinPlayers: 2,
      maxPlayers: 12,
      teamMode: "auto",
      requiredRoles: [],
      notes: "Friday challenge",
    };
  }

  async function makeOwner(squadId: string, userId: string) {
    await harness.db.update(squadMembers).set({ role: "owner" }).where(and(
      eq(squadMembers.squadId, squadId),
      eq(squadMembers.userId, userId),
    ));
  }

  async function seedSquadMatchWorld() {
    const host = await seedUser("Home Host");
    const homeMember = await seedUser("Home Member");
    const awayOwner = await seedUser("Away Owner");
    const awayMember = await seedUser("Away Member");
    const stranger = await seedUser("Stranger");
    const venue = await seedVenue();
    const home = await seedSquad(host.id, "Home United", [host.id, homeMember.id]);
    const away = await seedSquad(awayOwner.id, "Away Athletic", [awayOwner.id, awayMember.id]);
    await makeOwner(home.id, host.id);
    await makeOwner(away.id, awayOwner.id);
    return { host, homeMember, awayOwner, awayMember, stranger, venue, home, away };
  }

  it("creates a pending challenge with fixed home identity and auditable events", async () => {
    const world = await seedSquadMatchWorld();
    const created = await createMatchService(harness.db).createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );

    expect(created).toMatchObject({
      squad: { id: world.home.id },
      awaySquad: { id: world.away.id },
      opponentResponse: { status: "pending", respondedAt: null },
      teamMode: "none",
      viewer: { canManageMatch: true, canConvertToInSquad: true },
    });
    expect(created.players).toHaveLength(1);
    expect(created.players[0]?.squadId).toBe(world.home.id);
    expect((await harness.db.select().from(events)).map((event) => event.kind)).toEqual([
      "match.created",
      "match.opponent_invited",
      "rsvp.in",
      "match.published",
    ]);
    expect(notificationSpies.invited).toHaveBeenCalledWith(
      harness.db,
      null,
      created.id,
      world.host.id,
    );
  });

  it.each(["same", "private", "archived", "suspended", "missing"] as const)(
    "rejects a %s opponent without partial writes",
    async (kind) => {
      const world = await seedSquadMatchWorld();
      let awayId = world.away.id;
      if (kind === "same") awayId = world.home.id;
      if (kind === "missing") awayId = crypto.randomUUID();
      if (kind === "private") {
        await harness.db.update(squads).set({ visibility: "private" }).where(eq(squads.id, awayId));
      }
      if (kind === "archived") {
        await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, awayId));
      }
      if (kind === "suspended") {
        await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, awayId));
      }

      await expectCode(createMatchService(harness.db).createSquadMatch(
        squadInput(world.venue.id, world.home.id, awayId),
        world.host.id,
      ), "squad_not_found");
      expect(await harness.db.select().from(matches)).toHaveLength(0);
      expect(await harness.db.select().from(matchPlayers)).toHaveLength(0);
      expect(await harness.db.select().from(events)).toHaveLength(0);
    },
  );

  it("searches only public active opponents and excludes the selected home squad", async () => {
    const world = await seedSquadMatchWorld();
    const privateSquad = await seedSquad(world.stranger.id, "Away Private", [world.stranger.id]);
    await harness.db.update(squads).set({ visibility: "private" }).where(eq(squads.id, privateSquad.id));

    const results = await createMatchService(harness.db).searchSquadOpponents(
      world.home.id,
      "Away",
      world.host.id,
    );
    expect(results.map((result) => result.id)).toEqual([world.away.id]);
  });

  it("shows pending invitations to away controllers but not ordinary away members", async () => {
    const world = await seedSquadMatchWorld();
    const created = await createMatchService(harness.db).createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    const service = createMatchService(harness.db);

    await expectCode(service.get(created.id, world.awayMember.id), "not_found");
    const controllerView = await service.get(created.id, world.awayOwner.id);
    expect(controllerView.viewer).toMatchObject({
      canRespondForAwaySquad: true,
      canManageMatch: false,
    });
    await expectCode(service.get(created.id, world.stranger.id), "not_found");
  });

  it("keeps other matches and the RSVP row visible when an away squad is suspended", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const ordinary = await service.create(input(world.venue.id, world.home.id), world.host.id);
    const challenge = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    await harness.db.insert(matchPlayers).values({
      matchId: challenge.id,
      squadId: world.away.id,
      userId: world.awayMember.id,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });
    await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, world.away.id));

    const hostList = await service.list(world.host.id);
    expect(hostList.map((match) => match.id)).toEqual(expect.arrayContaining([ordinary.id, challenge.id]));
    expect(hostList.find((match) => match.id === challenge.id)).toMatchObject({
      awaySquad: null,
      opponentResponse: { status: "pending" },
    });
    const awayMemberList = await service.list(world.awayMember.id);
    expect(awayMemberList.find((match) => match.id === challenge.id)).toMatchObject({ awaySquad: null });
    await expectCode(service.get(challenge.id, world.host.id), "not_found");
  });

  it("closes pending and declined capabilities at kickoff and on cancellation", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const pending = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    await harness.db.update(matches).set({ kickoffAt: new Date(Date.now() - 1_000) })
      .where(eq(matches.id, pending.id));

    expect((await service.get(pending.id, world.awayOwner.id)).viewer.canRespondForAwaySquad).toBe(false);
    expect((await service.get(pending.id, world.host.id)).viewer.canConvertToInSquad).toBe(false);
    await expectCode(service.acceptSquadMatch(pending.id, world.awayOwner.id, { awayMinPlayers: 2 }), "rsvp_closed");
    await expectCode(service.declineSquadMatch(pending.id, world.awayOwner.id), "rsvp_closed");
    await expectCode(service.convertSquadMatch(pending.id, { teamMode: "none" }, world.host.id), "rsvp_closed");

    await harness.db.update(matches).set({
      awaySquadDeclinedAt: new Date(Date.now() - 2_000),
    }).where(eq(matches.id, pending.id));
    expect((await service.get(pending.id, world.host.id)).viewer.canConvertToInSquad).toBe(false);
    await expectCode(service.convertSquadMatch(pending.id, { teamMode: "none" }, world.host.id), "rsvp_closed");

    const cancelled = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    await harness.db.update(matches).set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(matches.id, cancelled.id));
    expect((await service.get(cancelled.id, world.host.id)).viewer.canConvertToInSquad).toBe(false);
    expect((await service.get(cancelled.id, world.awayOwner.id)).viewer.canRespondForAwaySquad).toBe(false);
  });

  it("accepts only through an away controller and then exposes the match to away members", async () => {
    const world = await seedSquadMatchWorld();
    const created = await createMatchService(harness.db).createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    const service = createMatchService(harness.db);

    await expectCode(service.acceptSquadMatch(created.id, world.awayMember.id), "forbidden");
    const accepted = await service.acceptSquadMatch(created.id, world.awayOwner.id, { awayMinPlayers: 2 });
    expect(accepted.opponentResponse?.status).toBe("accepted");
    expect(accepted.viewer.canManageMatch).toBe(true);
    const homeEdit = await service.updateDetails(created.id, {
      title: null, notes: "Home chair briefing.",
    }, world.host.id);
    expect(homeEdit.notes).toBe("Home chair briefing.");
    const awayEdit = await service.updateDetails(created.id, {
      title: null, notes: "Away chair amended the briefing.",
    }, world.awayOwner.id);
    expect(awayEdit.notes).toBe("Away chair amended the briefing.");
    expect((await service.get(created.id, world.awayMember.id)).awaySquad?.id).toBe(world.away.id);
  });

  it("grants broad cancellation only to an accepted away controller", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const created = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    await expectCode(cancelMatch(harness.db, null, {
      matchId: created.id,
      hostId: world.awayOwner.id,
    }), "forbidden");

    await service.acceptSquadMatch(created.id, world.awayOwner.id, { awayMinPlayers: 2 });
    await cancelMatch(harness.db, null, { matchId: created.id, hostId: world.awayOwner.id });
    expect((await service.get(created.id, world.awayOwner.id)).status).toBe("cancelled");
    const [event] = (await harness.db.select().from(events))
      .filter((candidate) => candidate.kind === "match.cancelled");
    expect(event?.payload).toMatchObject({ actingSquadId: world.away.id });
  });

  it("requires a dual controller to name the squad that withdrew", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    await harness.db.insert(squadMembers).values({
      squadId: world.away.id,
      userId: world.host.id,
      role: "manager",
    });
    const created = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    await service.acceptSquadMatch(created.id, world.awayOwner.id, { awayMinPlayers: 2 });

    await expectCode(cancelMatch(harness.db, null, {
      matchId: created.id,
      hostId: world.host.id,
    }), "validation_failed");
    await cancelMatch(harness.db, null, {
      matchId: created.id,
      hostId: world.host.id,
      actingSquadId: world.away.id,
    });
    const [event] = (await harness.db.select().from(events))
      .filter((candidate) => candidate.kind === "match.cancelled");
    expect(event?.payload).toMatchObject({ actingSquadId: world.away.id });
  });

  it("keeps acceptance filling until the away side has a confirmed player", async () => {
    const world = await seedSquadMatchWorld();
    const created = await createMatchService(harness.db).createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    const accepted = await createMatchService(harness.db).acceptSquadMatch(created.id, world.awayOwner.id, { awayMinPlayers: 2 });
    expect(accepted.status).toBe("filling");
    expect(accepted.lockedAt).toBeNull();
  });

  it("locks exactly once when acceptance completes the global and per-side floor", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const created = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    // An explicitly seeded pre-addendum challenge retains the reviewed total + side floor.
    await harness.db.update(matches).set({ homeMinPlayers: null, awayMinPlayers: null,
      homeSharesLineup: null, awaySharesLineup: null }).where(eq(matches.id, created.id));
    await harness.db.insert(matchPlayers).values({
      matchId: created.id,
      squadId: world.away.id,
      userId: world.awayMember.id,
      rsvp: "conditional",
      source: "app",
      isVerified: true,
    });

    // Pre-settings invitations are the one accept partition for which the
    // old empty body has its original meaning; settings mode needs a number.
    const accepted = await service.acceptSquadMatch(created.id, world.awayOwner.id);
    expect(accepted.status).toBe("locked");
    expect(accepted.lockedAt).not.toBeNull();
    expect(accepted.players.find((player) => player.userId === world.awayMember.id)?.rsvp).toBe("in");
    const kinds = (await harness.db.select().from(events)).map((event) => event.kind);
    expect(kinds.filter((kind) => kind === "match.opponent_accepted")).toHaveLength(1);
    expect(kinds.filter((kind) => kind === "match.locked")).toHaveLength(1);
  });

  it("declines once and lets a home controller convert atomically", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const created = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    const declined = await service.declineSquadMatch(created.id, world.awayOwner.id);
    expect(declined.opponentResponse?.status).toBe("declined");
    expect(notificationSpies.declined).toHaveBeenCalledWith(
      harness.db,
      null,
      created.id,
      world.awayOwner.id,
    );
    await expectCode(service.declineSquadMatch(created.id, world.awayOwner.id), "validation_failed");

    await harness.db.insert(matchPlayers).values({
      matchId: created.id,
      squadId: world.away.id,
      userId: world.awayMember.id,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });

    const converted = await service.convertSquadMatch(created.id, { teamMode: "auto" }, world.host.id);
    expect(converted).toMatchObject({ awaySquad: null, opponentResponse: null, teamMode: "auto" });
    expect(converted.players).toHaveLength(1);
    expect(converted.players.every((player) => player.squadId === null)).toBe(true);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, created.id));
    expect(stored).toMatchObject({
      awaySquadId: null,
      awaySquadAcceptedAt: null,
      awaySquadDeclinedAt: null,
      teamMode: "auto",
    });
  });

  it("publishes only the eligible home guest side while pending and both after acceptance", async () => {
    const world = await seedSquadMatchWorld();
    const service = createMatchService(harness.db);
    const created = await service.createSquadMatch(
      squadInput(world.venue.id, world.home.id, world.away.id),
      world.host.id,
    );
    expect((await getPublicMatch(harness.db, created.slug)).guestSquadChoices).toEqual([
      { id: world.home.id, name: world.home.name },
    ]);
    await service.acceptSquadMatch(created.id, world.awayOwner.id, { awayMinPlayers: 2 });
    expect((await getPublicMatch(harness.db, created.slug)).guestSquadChoices).toEqual([
      { id: world.home.id, name: world.home.name },
      { id: world.away.id, name: world.away.name },
    ]);
  });

  it("keeps a neutral organiser off the roster and draft until both squads accept", async () => {
    const world = await seedSquadMatchWorld();
    const organiser = world.stranger;
    await harness.db.insert(profiles).values({
      userId: organiser.id,
      displayName: "Neutral Organiser",
      nickname: "Whistle",
    });
    const service = createMatchService(harness.db);
    const { homeMinPlayers: _homeMinimum, ...baseInput } = squadInput(
      world.venue.id,
      world.home.id,
      world.away.id,
    );
    const created = await service.createSquadMatch({ ...baseInput, asOrganizer: true }, organiser.id);

    expect(created).toMatchObject({
      status: "draft",
      organizerId: organiser.id,
      organizerName: "Whistle",
      organizerSquadContacts: {
        home: { displayName: world.host.name },
        away: { displayName: world.awayOwner.name },
      },
      organizerCheckInCounts: { home: 0, away: 0 },
      homeSquadResponse: { status: "pending", respondedAt: null },
      opponentResponse: { status: "pending", respondedAt: null },
      counts: { confirmed: 0 },
      viewer: { isOrganizer: true, canManageMatch: true, canEditLineup: false, rsvp: null },
    });
    expect(created.players).toEqual([]);
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, created.id))).toEqual([]);

    const trailStart = new Date("2026-09-25T01:00:00.000Z");
    await harness.db.insert(events).values([
      { matchId: created.id, kind: "match.opponent_accepted", userId: world.homeMember.id,
        payload: { squadId: world.home.id }, createdAt: trailStart },
      { matchId: created.id, kind: "match.opponent_declined", userId: world.awayOwner.id,
        payload: { squadId: world.away.id }, createdAt: new Date(trailStart.getTime() + 1_000) },
      { matchId: created.id, kind: "match.result_reported", userId: organiser.id,
        payload: { representedSide: "organizer" }, createdAt: new Date(trailStart.getTime() + 2_000) },
      { matchId: created.id, kind: "match.result_corrected", userId: organiser.id,
        payload: { representedSide: "organizer" }, createdAt: new Date(trailStart.getTime() + 3_000) },
      { matchId: created.id, kind: "match.result_disputed", userId: world.host.id,
        payload: { representedSide: "home" }, createdAt: new Date(trailStart.getTime() + 4_000) },
      { matchId: created.id, kind: "match.kickoff_changed", userId: organiser.id,
        createdAt: new Date(trailStart.getTime() + 5_000) },
      { matchId: created.id, kind: "match.venue_changed", userId: organiser.id,
        createdAt: new Date(trailStart.getTime() + 6_000) },
      { matchId: created.id, kind: "rsvp.in", userId: world.homeMember.id,
        payload: { displayName: "Must not leak" }, createdAt: new Date(trailStart.getTime() + 7_000) },
      { matchId: created.id, kind: "lineup.updated", userId: world.host.id,
        createdAt: new Date(trailStart.getTime() + 8_000) },
      { matchId: created.id, kind: "role.claimed", userId: world.awayMember.id,
        createdAt: new Date(trailStart.getTime() + 9_000) },
    ]);
    expect((await service.get(created.id, organiser.id)).organizerTrail).toEqual([
      { kind: "squad_accepted", occurredAt: trailStart.toISOString(), actorName: null,
        squadName: world.home.name },
      { kind: "squad_declined", occurredAt: new Date(trailStart.getTime() + 1_000).toISOString(),
        actorName: world.awayOwner.name, squadName: world.away.name },
      { kind: "result_reported", occurredAt: new Date(trailStart.getTime() + 2_000).toISOString(),
        actorName: "Whistle", squadName: null },
      { kind: "result_corrected", occurredAt: new Date(trailStart.getTime() + 3_000).toISOString(),
        actorName: "Whistle", squadName: null },
      { kind: "result_disputed", occurredAt: new Date(trailStart.getTime() + 4_000).toISOString(),
        actorName: world.host.name, squadName: world.home.name },
      { kind: "kickoff_changed", occurredAt: new Date(trailStart.getTime() + 5_000).toISOString(),
        actorName: "Whistle", squadName: null },
      { kind: "venue_changed", occurredAt: new Date(trailStart.getTime() + 6_000).toISOString(),
        actorName: "Whistle", squadName: null },
    ]);

    const homeView = await service.get(created.id, world.host.id);
    const awayView = await service.get(created.id, world.awayOwner.id);
    expect(homeView.organizerTrail).toBeNull();
    expect(awayView.organizerTrail).toBeNull();
    expect(homeView.organizerName).toBe("Whistle");
    expect(awayView.organizerName).toBe("Whistle");
    expect(homeView).toMatchObject({ organizerSquadContacts: null, organizerCheckInCounts: null });
    expect(awayView).toMatchObject({ organizerSquadContacts: null, organizerCheckInCounts: null });
    expect(homeView.viewer).toMatchObject({ canRespondForHomeSquad: true, canRespondForAwaySquad: false });
    expect(awayView.viewer).toMatchObject({ canRespondForHomeSquad: false, canRespondForAwaySquad: true });
    await expectCode(service.updateDetails(created.id, { title: "Side edit", notes: null }, world.host.id), "not_found");
    expect((await service.updateDetails(created.id, {
      title: "Organiser edit",
      notes: "Neutral fixture",
    }, organiser.id)).title).toBe("Organiser edit");

    const awayAccepted = await service.acceptSquadMatch(created.id, world.awayOwner.id, {
      actingSquadId: world.away.id,
      minPlayers: 3,
      shareLineupWithOpponent: false,
    });
    expect(awayAccepted.status).toBe("draft");
    expect(awayAccepted.opponentResponse?.status).toBe("accepted");

    const opened = await service.acceptSquadMatch(created.id, world.host.id, {
      actingSquadId: world.home.id,
      minPlayers: 4,
      shareLineupWithOpponent: true,
    });
    expect(opened).toMatchObject({
      status: "filling",
      minPlayers: 7,
      homeSquadResponse: { status: "accepted" },
      opponentResponse: { status: "accepted" },
      squadMatchSettings: {
        homeMinPlayers: 4,
        awayMinPlayers: 3,
        homeSharesLineup: true,
        awaySharesLineup: false,
      },
    });
    expect(opened.players).toEqual([]);
    await harness.db.insert(matchPlayers).values([
      { matchId: created.id, squadId: world.home.id, userId: world.host.id,
        rsvp: "in", checkedInAt: new Date(), team: "a", lineupPosition: "def", lineupOrdinal: 1 },
      { matchId: created.id, squadId: world.home.id, userId: world.homeMember.id,
        rsvp: "in", checkedInAt: new Date(), team: "a", lineupPosition: "fwd", lineupOrdinal: 1 },
      { matchId: created.id, squadId: world.away.id, userId: world.awayOwner.id,
        rsvp: "in", checkedInAt: new Date(), team: "b", lineupPosition: "gk", lineupOrdinal: 1 },
      { matchId: created.id, squadId: world.away.id, userId: world.awayMember.id,
        rsvp: "in", team: "b", lineupPosition: "mid", lineupOrdinal: 1 },
    ]);
    const organizerView = await service.get(created.id, organiser.id);
    expect(organizerView).toMatchObject({
      organizerSquadContacts: {
        home: { displayName: world.host.name },
        away: { displayName: world.awayOwner.name },
      },
      organizerCheckInCounts: { home: 2, away: 1 },
    });
    expect(organizerView.players).toEqual([]);
    expect(organizerView.organizerTeamSheets).toEqual({
      home: [
        { displayName: world.host.name, jerseyNo: null, team: "a", lineupSlot: { position: "def", ordinal: 1 } },
        { displayName: world.homeMember.name, jerseyNo: null, team: "a", lineupSlot: { position: "fwd", ordinal: 1 } },
      ].sort((left, right) => left.displayName.localeCompare(right.displayName)),
      away: null,
    });

    await harness.db.update(matches).set({
      homeSharesLineup: false,
      awaySharesLineup: true,
    }).where(eq(matches.id, created.id));
    const mirroredOrganizerView = await service.get(created.id, organiser.id);
    expect(mirroredOrganizerView.players).toEqual([]);
    expect(mirroredOrganizerView.organizerTeamSheets).toEqual({
      home: null,
      away: [
        { displayName: world.awayOwner.name, jerseyNo: null, team: "b", lineupSlot: { position: "gk", ordinal: 1 } },
        { displayName: world.awayMember.name, jerseyNo: null, team: "b", lineupSlot: { position: "mid", ordinal: 1 } },
      ].sort((left, right) => left.displayName.localeCompare(right.displayName)),
    });
    for (const viewerId of [world.host.id, world.awayOwner.id, world.homeMember.id]) {
      expect(await service.get(created.id, viewerId)).toMatchObject({
        organizerSquadContacts: null,
        organizerCheckInCounts: null,
        organizerTeamSheets: null,
      });
    }
    expect((await service.get(created.id, world.homeMember.id)).organizerTrail).toBeNull();
    // The neutral seat is a per-match identity, not a snapshot of membership at creation.
    // Joining home later as a manager must not recover response, roster, or lineup authority.
    await harness.db.insert(squadMembers).values({
      squadId: world.home.id,
      userId: organiser.id,
      role: "manager",
    });
    expect((await service.get(created.id, organiser.id)).viewer).toMatchObject({
      isOrganizer: true,
      canRespondForHomeSquad: false,
      canRespondForAwaySquad: false,
      canEditLineup: false,
    });
    await expectCode(setRsvp(harness.db, {
      matchId: created.id,
      userId: organiser.id,
      requested: "in",
    }), "forbidden");
    await expectCode(addPlayer(harness.db, {
      matchId: created.id,
      hostId: organiser.id,
      name: "Organiser guest",
    }), "forbidden");
    await addPlayer(harness.db, {
      matchId: created.id,
      hostId: world.host.id,
      squadId: world.home.id,
      name: "Home guest",
    });
    const withGuest = await service.get(created.id, world.host.id);
    const homeGuest = withGuest.players.find((player) => player.displayName === "Home guest")!;
    await expectCode(removePlayer(harness.db, {
      matchId: created.id,
      playerId: homeGuest.id,
      hostId: organiser.id,
    }), "forbidden");
    await expectCode(cancelMatch(harness.db, null, {
      matchId: created.id,
      hostId: world.host.id,
      actingSquadId: world.home.id,
    }), "forbidden");
    await cancelMatch(harness.db, null, { matchId: created.id, hostId: organiser.id });
    expect((await service.get(created.id, organiser.id)).status).toBe("cancelled");
  });

  it("ends an organiser fixture when either invited squad declines", async () => {
    const world = await seedSquadMatchWorld();
    const { homeMinPlayers: _homeMinimum, ...baseInput } = squadInput(
      world.venue.id,
      world.home.id,
      world.away.id,
    );
    const service = createMatchService(harness.db);
    const created = await service.createSquadMatch({ ...baseInput, asOrganizer: true }, world.stranger.id);
    const declined = await service.declineSquadMatch(created.id, world.host.id, {
      actingSquadId: world.home.id,
    });

    expect(declined.status).toBe("cancelled");
    expect(declined.homeSquadResponse?.status).toBe("declined");
    expect(declined.opponentResponse?.status).toBe("pending");
  });
});
