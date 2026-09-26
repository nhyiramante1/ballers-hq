import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  competitionEntries,
  competitions,
  matches,
  profiles,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../errors";
import { createCompetitionService } from "./service";
import { createMatchService } from "../match/service";
import { archiveSquad } from "../squad/maintenance";
import { leaveSquad } from "../squad/leave";
import { setSquadSuspension } from "../moderation/service";

describe("competition invitations against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    vi.stubEnv("QSTASH_TOKEN", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const id = crypto.randomUUID();
    const [user] = await harness.db.insert(users).values({
      id,
      name,
      email: `${name.toLowerCase()}-${id}@example.com`,
      emailVerified: false,
    }).returning();
    await harness.db.insert(profiles).values({ userId: id, displayName: name });
    return user!;
  }

  async function seedSquad(
    ownerId: string,
    name: string,
    options: { visibility?: "public" | "private"; archived?: boolean; suspended?: boolean } = {},
  ) {
    const [squad] = await harness.db.insert(squads).values({
      name,
      normalizedHandle: `${name.toLowerCase().replaceAll(" ", "-")}-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: ownerId,
      visibility: options.visibility ?? "public",
      archivedAt: options.archived ? new Date() : null,
      suspendedAt: options.suspended ? new Date() : null,
    }).returning();
    await harness.db.insert(squadMembers).values({
      squadId: squad!.id,
      userId: ownerId,
      role: "owner",
    });
    return squad!;
  }

  async function seedInvites(count: number, organizerId: string) {
    const result = [];
    for (let index = 0; index < count; index += 1) {
      const owner = await seedUser(`Owner${index}`);
      result.push({ owner, squad: await seedSquad(owner.id, `Squad ${index}`) });
    }
    expect(result.every(({ owner }) => owner.id !== organizerId)).toBe(true);
    return result;
  }

  async function seedVenue() {
    const [venue] = await harness.db.insert(venues).values({
      name: "Competition Field", area: "Campus", lat: 42.9, lng: -85.6,
    }).returning();
    return venue!;
  }

  async function expectCode(promise: Promise<unknown>, code: ApiError["code"]): Promise<void> {
    await expect(promise).rejects.toMatchObject({ code });
  }

  it("creates a league and invites each public active squad once", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);

    const created = await createCompetitionService(harness.db).create({
      name: "  Fall League  ",
      format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);

    expect(created).toMatchObject({
      name: "Fall League",
      format: "league",
      status: "inviting",
      organizerUserId: organizer.id,
    });
    expect(created.entries).toHaveLength(3);
    expect(created.entries.map((entry) => entry.seed)).toEqual([null, null, null]);
    expect(created.entries.every((entry) => entry.acceptedAt === null && entry.declinedAt === null))
      .toBe(true);
  });

  it("preserves knockout invitation order as deterministic seeds", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(4, organizer.id);
    const created = await createCompetitionService(harness.db).create({
      name: "Campus Cup",
      format: "knockout",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    expect(created.entries.map((entry) => [entry.squadId, entry.seed])).toEqual(
      invited.map(({ squad }, index) => [squad.id, index + 1]),
    );
  });

  it.each([
    ["league", 2], ["league", 13], ["knockout", 3], ["knockout", 17],
  ] as const)("refuses an invalid %s invitation count without partial writes", async (format, count) => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(count, organizer.id);
    await expectCode(createCompetitionService(harness.db).create({
      name: "Invalid field",
      format,
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id), "validation_failed");
    expect(await harness.db.select().from(competitions)).toHaveLength(0);
    expect(await harness.db.select().from(competitionEntries)).toHaveLength(0);
  });

  it.each(["x", "x".repeat(61), "f u c k league"])(
    "refuses an invalid competition name before writing: %s",
    async (name) => {
      const organizer = await seedUser("Organizer");
      const invited = await seedInvites(3, organizer.id);
      await expectCode(createCompetitionService(harness.db).create({
        name, format: "league", squadIds: invited.map(({ squad }) => squad.id),
      }, organizer.id), "validation_failed");
      expect(await harness.db.select().from(competitions)).toHaveLength(0);
    },
  );

  it("uses the organiser-fixture admission path for duplicates, private squads, and membership", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const service = createCompetitionService(harness.db);

    await expectCode(service.create({
      name: "Duplicate League", format: "league",
      squadIds: [invited[0]!.squad.id, invited[0]!.squad.id, invited[1]!.squad.id],
    }, organizer.id), "validation_failed");

    await harness.db.update(squads).set({ visibility: "private" })
      .where(eq(squads.id, invited[2]!.squad.id));
    await expectCode(service.create({
      name: "Private League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id), "squad_not_found");

    await harness.db.update(squads).set({ visibility: "public" })
      .where(eq(squads.id, invited[2]!.squad.id));
    await harness.db.insert(squadMembers).values({
      squadId: invited[2]!.squad.id, userId: organizer.id, role: "member",
    });
    await expectCode(service.create({
      name: "Biased League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id), "validation_failed");
    expect(await harness.db.select().from(competitions)).toHaveLength(0);
  });

  it("records controlled responses once and activates only after every invite is answered", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Response League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    const firstAt = new Date("2026-09-26T18:00:00.000Z");
    const secondAt = new Date("2026-09-26T18:01:00.000Z");
    const finalAt = new Date("2026-09-26T18:02:00.000Z");

    expect((await service.respond(created.id, invited[0]!.squad.id,
      { response: "accepted" }, invited[0]!.owner.id, firstAt)).status).toBe("inviting");
    expect((await service.respond(created.id, invited[1]!.squad.id,
      { response: "declined" }, invited[1]!.owner.id, secondAt)).status).toBe("inviting");
    const active = await service.respond(created.id, invited[2]!.squad.id,
      { response: "accepted" }, invited[2]!.owner.id, finalAt);

    expect(active.status).toBe("active");
    expect(active.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ squadId: invited[0]!.squad.id, acceptedAt: firstAt,
        respondedBy: invited[0]!.owner.id }),
      expect.objectContaining({ squadId: invited[1]!.squad.id, declinedAt: secondAt,
        respondedBy: invited[1]!.owner.id }),
    ]));
    await expectCode(service.respond(created.id, invited[0]!.squad.id,
      { response: "declined" }, invited[0]!.owner.id), "validation_failed");
  });

  it("refuses an outsider and a controller of an inactive squad without recording a response", async () => {
    const organizer = await seedUser("Organizer");
    const outsider = await seedUser("Outsider");
    const invited = await seedInvites(3, organizer.id);
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Guarded League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    await expectCode(service.respond(created.id, invited[0]!.squad.id,
      { response: "accepted" }, outsider.id), "forbidden");
    await harness.db.update(squads).set({ archivedAt: new Date() })
      .where(eq(squads.id, invited[0]!.squad.id));
    await expectCode(service.respond(created.id, invited[0]!.squad.id,
      { response: "accepted" }, invited[0]!.owner.id), "forbidden");
    const [entry] = await harness.db.select().from(competitionEntries)
      .where(eq(competitionEntries.squadId, invited[0]!.squad.id));
    expect(entry).toMatchObject({ acceptedAt: null, declinedAt: null, respondedBy: null });
  });

  it("creates a fixture through the organiser path with both entry responses carried", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const venue = await seedVenue();
    const competitionService = createCompetitionService(harness.db);
    const created = await competitionService.create({
      name: "Scheduled League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    const responses = [];
    for (const [index, invite] of invited.entries()) {
      const at = new Date(`2026-09-26T18:0${index}:00.000Z`);
      await competitionService.respond(created.id, invite.squad.id,
        { response: "accepted" }, invite.owner.id, at);
      responses.push({ at, by: invite.owner.id });
    }

    const detail = await createMatchService(harness.db).createSquadMatch({
      homeSquadId: invited[0]!.squad.id,
      awaySquadId: invited[1]!.squad.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      durationMin: 90,
      maxPlayers: null,
      teamMode: "none",
      requiredRoles: [],
      notes: null,
      asOrganizer: true,
    }, organizer.id, {
      competitionId: created.id,
      round: 1,
      homeResponse: responses[0]!,
      awayResponse: responses[1]!,
    });

    expect(detail).toMatchObject({
      status: "filling",
      opponentResponse: { status: "accepted", respondedAt: responses[1]!.at.toISOString() },
    });
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, detail.id));
    expect(stored).toMatchObject({
      competitionId: created.id,
      competitionRound: 1,
      homeSquadAcceptedAt: responses[0]!.at,
      awaySquadAcceptedAt: responses[1]!.at,
      homeMinPlayers: 2,
      awayMinPlayers: 2,
      minPlayers: 4,
    });
  });

  it("cancels unplayed competition fixtures on last-member leave, archive, and suspension", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(4, organizer.id);
    const venue = await seedVenue();
    const competitionService = createCompetitionService(harness.db);
    const created = await competitionService.create({
      name: "Lifecycle Cup", format: "knockout",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    const responseAt = new Date("2026-09-26T18:00:00.000Z");
    for (const invite of invited) {
      await competitionService.respond(created.id, invite.squad.id,
        { response: "accepted" }, invite.owner.id, responseAt);
    }
    const createFixture = (home: number, away: number) => createMatchService(harness.db).createSquadMatch({
      homeSquadId: invited[home]!.squad.id,
      awaySquadId: invited[away]!.squad.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      durationMin: 90, maxPlayers: null, teamMode: "none", requiredRoles: [], notes: null,
      asOrganizer: true,
    }, organizer.id, {
      competitionId: created.id, round: 1,
      homeResponse: { at: responseAt, by: invited[home]!.owner.id },
      awayResponse: { at: responseAt, by: invited[away]!.owner.id },
    });
    const leavingFixture = await createFixture(0, 1);
    const archivedFixture = await createFixture(1, 2);
    const suspendedFixture = await createFixture(2, 3);
    await leaveSquad(harness.db, {
      squadId: invited[0]!.squad.id,
      userId: invited[0]!.owner.id,
      now: new Date("2026-09-26T18:30:00.000Z"),
    });
    expect((await harness.db.select().from(matches).where(eq(matches.id, leavingFixture.id)))[0])
      .toMatchObject({ status: "cancelled", cancelledAt: expect.any(Date) });

    await archiveSquad(harness.db, {
      squadId: invited[1]!.squad.id,
      ownerId: invited[1]!.owner.id,
      now: new Date("2026-09-26T19:00:00.000Z"),
    });
    expect((await harness.db.select().from(matches).where(eq(matches.id, archivedFixture.id)))[0])
      .toMatchObject({ status: "cancelled", cancelledAt: expect.any(Date) });

    vi.stubEnv("MODERATION_OPERATOR_USER_IDS", organizer.id);
    await setSquadSuspension(harness.db, {
      operatorId: organizer.id,
      squadId: invited[3]!.squad.id,
      input: { suspended: true, reason: "Competition safety" },
      now: new Date("2026-09-26T20:00:00.000Z"),
    });
    expect((await harness.db.select().from(matches).where(eq(matches.id, suspendedFixture.id)))[0])
      .toMatchObject({ status: "cancelled", cancelledAt: expect.any(Date) });
  });

  it("preserves a played competition fixture when its squad is archived", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const venue = await seedVenue();
    const competitionService = createCompetitionService(harness.db);
    const created = await competitionService.create({
      name: "Played League", format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    const responseAt = new Date("2026-09-20T18:00:00.000Z");
    for (const invite of invited) {
      await competitionService.respond(created.id, invite.squad.id,
        { response: "accepted" }, invite.owner.id, responseAt);
    }
    const fixture = await createMatchService(harness.db).createSquadMatch({
      homeSquadId: invited[0]!.squad.id, awaySquadId: invited[1]!.squad.id,
      venueId: venue.id, kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      durationMin: 90, maxPlayers: null, teamMode: "none", requiredRoles: [], notes: null,
      asOrganizer: true,
    }, organizer.id, {
      competitionId: created.id, round: 1,
      homeResponse: { at: responseAt, by: invited[0]!.owner.id },
      awayResponse: { at: responseAt, by: invited[1]!.owner.id },
    });
    const reportedAt = new Date("2026-09-22T18:00:00.000Z");
    await harness.db.update(matches).set({
      resultOutcome: "home_win",
      resultReportedAt: reportedAt,
      resultReportedBy: organizer.id,
      resultChallengeClosesAt: new Date("2026-09-25T18:00:00.000Z"),
      resultRevision: 1,
    }).where(eq(matches.id, fixture.id));

    await archiveSquad(harness.db, {
      squadId: invited[0]!.squad.id,
      ownerId: invited[0]!.owner.id,
      now: new Date("2026-09-26T18:00:00.000Z"),
    });
    expect((await harness.db.select().from(matches).where(eq(matches.id, fixture.id)))[0])
      .toMatchObject({ status: "filling", cancelledAt: null, resultRevision: 1 });
  });
});
