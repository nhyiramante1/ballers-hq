import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  competitionEntries,
  competitions,
  matchRoles,
  matches,
  profiles,
  pushTokens,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { eq, inArray } from "drizzle-orm";
import { roundRobin } from "@campus-ball/shared/competition";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../errors";
import { createCompetitionService } from "./service";
import { createMatchService } from "../match/service";
import { archiveSquad } from "../squad/maintenance";
import { leaveSquad } from "../squad/leave";
import { setSquadSuspension } from "../moderation/service";
import * as pushRuntime from "../push/runtime";
import type { ApnsSender, PushNotification } from "../push/apns";

describe("competition invitations against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    vi.stubEnv("QSTASH_TOKEN", "");
  });

  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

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

  it("gives the organiser, and only the organiser, the accepted squads' pitches to schedule at", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Pitch League", format: "league", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    await service.respond(created.competition.id, invited[0]!.squad.id, { accept: true }, invited[0]!.owner.id);
    await service.respond(created.competition.id, invited[1]!.squad.id, { accept: false }, invited[1]!.owner.id);
    await harness.db.insert(venues).values([
      { name: "Accepted Ground", area: "City", lat: 1, lng: 1, squadId: invited[0]!.squad.id },
      { name: "Declined Ground", area: "City", lat: 2, lng: 2, squadId: invited[1]!.squad.id },
      { name: "Retired Ground", area: "City", lat: 3, lng: 3, squadId: invited[0]!.squad.id, isActive: false },
    ]);

    const asOrganizer = await service.get(created.competition.id, organizer.id);
    expect(asOrganizer.venues).toEqual([
      expect.objectContaining({ name: "Accepted Ground", squadId: invited[0]!.squad.id, addedByName: invited[0]!.squad.name }),
    ]);
    const asMember = await service.get(created.competition.id, invited[0]!.owner.id);
    expect(asMember.venues).toBeUndefined();
  });

  it("creates a league and invites each public active squad once", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    await harness.db.update(squads).set({
      crest: "lion", crestPrimary: "crimson", crestSecondary: "gold",
    }).where(eq(squads.id, invited[0]!.squad.id));

    const created = await createCompetitionService(harness.db).create({
      name: "  Fall League  ",
      format: "league",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);

    expect(created.competition).toMatchObject({
      name: "Fall League", format: "league", status: "inviting",
      progress: { completed: 0, total: 0 },
    });
    expect(created.viewer).toEqual({ isOrganizer: true });
    expect(created.competition.entries).toHaveLength(3);
    expect(created.competition.entries.map((entry) => entry.seed)).toEqual([1, 2, 3]);
    expect(created.competition.entries.every((entry) => entry.status === "invited")).toBe(true);
    expect(created.competition.entries.map((entry) => entry.crest)).toEqual([
      { id: "lion", primary: "crimson", secondary: "gold" }, null, null,
    ]);
  });

  it("preserves knockout invitation order as deterministic seeds", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(4, organizer.id);
    const created = await createCompetitionService(harness.db).create({
      name: "Campus Cup",
      format: "knockout",
      squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    expect(created.competition.entries.map((entry) => [entry.squadId, entry.seed])).toEqual(
      invited.map(({ squad }, index) => [squad.id, index + 1]),
    );
    const stored = await harness.db.select().from(competitionEntries)
      .where(eq(competitionEntries.competitionId, created.competition.id));
    await expect(harness.db.update(competitionEntries).set({ seed: stored[0]!.seed })
      .where(eq(competitionEntries.id, stored[1]!.id))).rejects.toThrow();
    await expect(harness.db.update(competitionEntries).set({ seed: null as unknown as number })
      .where(eq(competitionEntries.id, stored[1]!.id))).rejects.toThrow();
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

    const first = await service.respond(created.competition.id, invited[0]!.squad.id,
      { accept: true }, invited[0]!.owner.id, firstAt);
    expect(first.competition.status).toBe("inviting");
    expect(first.competition.progress).toEqual({ completed: 0, total: 0 });
    expect((await service.respond(created.competition.id, invited[1]!.squad.id,
      { accept: false }, invited[1]!.owner.id, secondAt)).competition.status).toBe("inviting");
    const active = await service.respond(created.competition.id, invited[2]!.squad.id,
      { accept: true }, invited[2]!.owner.id, finalAt);

    expect(active.competition.status).toBe("inviting");
    expect(active.competition.progress).toEqual({ completed: 0, total: 1 });
    expect(active.competition.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ squadId: invited[0]!.squad.id, status: "accepted" }),
      expect.objectContaining({ squadId: invited[1]!.squad.id, status: "declined" }),
    ]));
    expect(await service.list(invited[1]!.owner.id)).toHaveLength(0);
    expect(await service.list(organizer.id)).toEqual([
      expect.objectContaining({ progress: { completed: 0, total: 1 } }),
    ]);
    await expectCode(service.respond(created.competition.id, invited[0]!.squad.id,
      { accept: false }, invited[0]!.owner.id), "validation_failed");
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
    await harness.db.insert(squadMembers).values({
      squadId: invited[0]!.squad.id, userId: outsider.id, role: "member",
    });
    await expectCode(service.respond(created.competition.id, invited[0]!.squad.id,
      { accept: true }, outsider.id), "forbidden");
    await harness.db.update(squads).set({ archivedAt: new Date() })
      .where(eq(squads.id, invited[0]!.squad.id));
    await expectCode(service.respond(created.competition.id, invited[0]!.squad.id,
      { accept: true }, invited[0]!.owner.id), "forbidden");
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
      await competitionService.respond(created.competition.id, invite.squad.id,
        { accept: true }, invite.owner.id, at);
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
      competitionId: created.competition.id,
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
      competitionId: created.competition.id,
      competitionRound: 1,
      homeSquadAcceptedAt: responses[0]!.at,
      awaySquadAcceptedAt: responses[1]!.at,
      homeMinPlayers: 2,
      awayMinPlayers: 2,
      minPlayers: 4,
    });
    await expectCode(createMatchService(harness.db).stepDownOrganizer(detail.id, organizer.id),
      "validation_failed");
    expect((await harness.db.select().from(matches).where(eq(matches.id, detail.id)))[0]?.organizerUserId)
      .toBe(organizer.id);
  });

  it("schedules the exact league round from accepted entries and exposes it to participating squads", async () => {
    const organizer = await seedUser("Organizer");
    const outsider = await seedUser("Outsider");
    const invited = await seedInvites(4, organizer.id);
    const venues = [await seedVenue(), await seedVenue()];
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Round League", format: "league", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    for (const invite of invited) {
      await service.respond(created.competition.id, invite.squad.id,
        { accept: true }, invite.owner.id, new Date("2026-09-26T18:00:00.000Z"));
    }
    const kickoff = new Date(Date.now() + 24 * 60 * 60_000);
    const detail = await service.schedule(created.competition.id, {
      round: 1,
      fixtures: venues.map((venue, index) => ({
        venueId: venue.id,
        kickoffAt: new Date(kickoff.getTime() + index * 2 * 60 * 60_000).toISOString(),
      })),
    }, organizer.id);

    expect(detail.competition.status).toBe("scheduled");
    expect(detail.competition.progress).toEqual({ completed: 0, total: 6 });
    expect(detail.fixtures).toHaveLength(2);
    expect(detail.fixtures.every(fixture => fixture.round === 1 && fixture.counted === false)).toBe(true);
    expect(detail.fixtures.map(({ homeSquadId, awaySquadId }) => ({ homeSquadId, awaySquadId })))
      .toEqual(roundRobin(invited.map(({ squad }) => squad.id))
        .filter(pairing => pairing.round === 1)
        .map(({ homeSquadId, awaySquadId }) => ({ homeSquadId, awaySquadId })));
    const stored = await harness.db.select().from(matches)
      .where(eq(matches.competitionId, created.competition.id));
    expect(stored).toHaveLength(2);
    expect(stored.every(match => match.homeSquadAcceptedAt !== null &&
      match.awaySquadAcceptedAt !== null && match.status === "filling")).toBe(true);
    expect(await harness.db.select().from(matchRoles)
      .where(inArray(matchRoles.matchId, stored.map((match) => match.id))))
      .toEqual([]);
    expect(await service.list(organizer.id)).toHaveLength(1);
    expect(await service.list(invited[0]!.owner.id)).toHaveLength(1);
    expect(await service.list(outsider.id)).toHaveLength(0);
    expect((await service.get(created.competition.id, organizer.id)).viewer)
      .toEqual({ isOrganizer: true });
    expect((await service.get(created.competition.id, invited[0]!.owner.id)).viewer)
      .toEqual({ isOrganizer: false });
    await expectCode(service.schedule(created.competition.id, {
      round: 1, fixtures: venues.map(venue => ({ venueId: venue.id, kickoffAt: kickoff.toISOString() })),
    }, organizer.id), "validation_failed");
  });

  it("announces scheduled fixtures to both sides once after commit without repeating a round", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const overlap = await seedUser("Overlap");
    const quiet = await seedUser("Quiet");
    await harness.db.update(profiles).set({ matchCallsNotificationsEnabled: false }).where(eq(profiles.userId, quiet.id));
    await harness.db.insert(squadMembers).values(invited.flatMap(({ squad }) => [
      { squadId: squad.id, userId: overlap.id, role: "member" as const },
      { squadId: squad.id, userId: quiet.id, role: "member" as const },
    ]));
    await harness.db.insert(pushTokens).values([organizer, overlap, quiet, ...invited.map(({ owner }) => owner)]
      .map(user => ({ userId: user.id, token: `token-${user.id}`, platform: "ios" as const })));
    const venue = await seedVenue();
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Notification League", format: "league", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    for (const invite of invited) {
      await service.respond(created.competition.id, invite.squad.id, { accept: true }, invite.owner.id);
    }
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const send: ApnsSender = async (tokens, notification) => {
      expect(await harness.db.select().from(matches).where(eq(matches.slug, notification.slug!))).toHaveLength(1);
      calls.push({ tokens, notification });
      return tokens.map(token => ({ token, status: 200, outcome: "delivered" as const }));
    };
    vi.spyOn(pushRuntime, "bestEffortApnsSender").mockReturnValue(send);
    const input = { round: 1, fixtures: [{ venueId: venue.id, kickoffAt: new Date(Date.now() + 86_400_000).toISOString() }] };
    const detail = await service.schedule(created.competition.id, input, organizer.id);
    expect(calls).toHaveLength(1);
    const fixture = detail.fixtures[0]!;
    const owners = invited.filter(({ squad }) => [fixture.homeSquadId, fixture.awaySquadId].includes(squad.id));
    expect([...calls[0]!.tokens].sort()).toEqual([`token-${overlap.id}`, ...owners.map(({ owner }) => `token-${owner.id}`)].sort());
    expect(calls[0]!.notification).toMatchObject({ title: "New ball called", mode: "playing" });
    await expectCode(service.schedule(created.competition.id, input, organizer.id), "validation_failed");
    expect(calls).toHaveLength(1);
  });

  it("requires complete responses, organiser authority, and one schedule per pairing", async () => {
    const organizer = await seedUser("Organizer");
    const outsider = await seedUser("Outsider");
    const invited = await seedInvites(3, organizer.id);
    const venue = await seedVenue();
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Guarded Schedule", format: "league", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    const oneFixture = { round: 1, fixtures: [{
      venueId: venue.id, kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    }] };
    await expectCode(service.schedule(created.competition.id, oneFixture, organizer.id), "validation_failed");
    for (const invite of invited) {
      await service.respond(created.competition.id, invite.squad.id, { accept: true }, invite.owner.id);
    }
    await expectCode(service.schedule(created.competition.id, oneFixture, outsider.id), "forbidden");
    await expectCode(service.schedule(created.competition.id,
      { ...oneFixture, fixtures: [] }, organizer.id), "validation_failed");
    await expectCode(service.schedule(created.competition.id, {
      ...oneFixture,
      fixtures: [{ ...oneFixture.fixtures[0]!, venueId: crypto.randomUUID() }],
    }, organizer.id), "validation_failed");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
  });

  it("serializes competing requests for the same competition round", async () => {
    const organizer = await seedUser("Organizer");
    const invited = await seedInvites(3, organizer.id);
    const venues = [await seedVenue(), await seedVenue()];
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Concurrent League", format: "league", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    for (const invite of invited) {
      await service.respond(created.competition.id, invite.squad.id,
        { accept: true }, invite.owner.id);
    }
    const kickoff = Date.now() + 24 * 60 * 60_000;
    const attempts = await Promise.allSettled(venues.map((venue, index) => service.schedule(
      created.competition.id,
      { round: 1, fixtures: [{
        venueId: venue.id,
        kickoffAt: new Date(kickoff + index * 3 * 60 * 60_000).toISOString(),
      }] },
      organizer.id,
    )));

    expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter(result => result.status === "rejected")).toHaveLength(1);
    expect(await harness.db.select().from(matches)
      .where(eq(matches.competitionId, created.competition.id))).toHaveLength(1);
  });

  it("advances counted knockout winners and requires a counted draw tiebreak", async () => {
    const organizer = await seedUser("Organizer");
    const outsider = await seedUser("Outsider");
    const invited = await seedInvites(4, organizer.id);
    const venues = [await seedVenue(), await seedVenue()];
    const service = createCompetitionService(harness.db);
    const created = await service.create({
      name: "Tiebreak Cup", format: "knockout", squadIds: invited.map(({ squad }) => squad.id),
    }, organizer.id);
    for (const invite of invited) {
      await service.respond(created.competition.id, invite.squad.id, { accept: true }, invite.owner.id);
    }
    const kickoff = new Date(Date.now() + 24 * 60 * 60_000);
    const quarter = await service.schedule(created.competition.id, {
      round: 1,
      fixtures: venues.map((venue, index) => ({
        venueId: venue.id,
        kickoffAt: new Date(kickoff.getTime() + index * 2 * 60 * 60_000).toISOString(),
      })),
    }, organizer.id);
    const decided = quarter.fixtures[0]!;
    const drawn = quarter.fixtures[1]!;
    const countedAt = new Date("2026-09-26T18:00:00.000Z");
    await harness.db.update(matches).set({
      resultOutcome: "home_win", resultReportedAt: new Date("2026-09-20T18:00:00.000Z"),
      resultReportedBy: organizer.id, resultChallengeClosesAt: countedAt, resultRevision: 1,
    }).where(eq(matches.id, decided.matchId));
    await harness.db.update(matches).set({
      resultOutcome: "draw", resultReportedAt: new Date("2026-09-20T18:00:00.000Z"),
      resultReportedBy: organizer.id, resultChallengeClosesAt: countedAt, resultRevision: 1,
    }).where(eq(matches.id, drawn.matchId));
    const afterCounted = new Date("2026-09-26T18:00:00.001Z");

    await expectCode(service.setTiebreak(drawn.matchId,
      { winnerSquadId: drawn.homeSquadId }, outsider.id, afterCounted), "forbidden");
    await expectCode(service.setTiebreak(drawn.matchId,
      { winnerSquadId: crypto.randomUUID() }, organizer.id, afterCounted), "validation_failed");
    await expectCode(service.setTiebreak(drawn.matchId,
      { winnerSquadId: drawn.homeSquadId }, organizer.id,
      new Date(countedAt.getTime() - 1)), "validation_failed");
    const resolved = await service.setTiebreak(drawn.matchId,
      { winnerSquadId: drawn.awaySquadId }, organizer.id, afterCounted);
    expect(resolved.competition.progress).toEqual({ completed: 2, total: 3 });
    expect(resolved.fixtures.find(fixture => fixture.matchId === drawn.matchId)?.tiebreakWinnerSquadId)
      .toBe(drawn.awaySquadId);

    const final = await service.schedule(created.competition.id, {
      round: 2,
      fixtures: [{ venueId: venues[0]!.id,
        kickoffAt: new Date(kickoff.getTime() + 48 * 60 * 60_000).toISOString() }],
    }, organizer.id);
    const finalFixture = final.fixtures.find(fixture => fixture.round === 2)!;
    expect(new Set([finalFixture.homeSquadId, finalFixture.awaySquadId]))
      .toEqual(new Set([decided.homeSquadId, drawn.awaySquadId]));
    await expectCode(service.setTiebreak(drawn.matchId,
      { winnerSquadId: drawn.homeSquadId }, organizer.id, afterCounted), "validation_failed");
    const unchanged = await service.get(created.competition.id, organizer.id, afterCounted);
    expect(unchanged.fixtures.find(fixture => fixture.matchId === drawn.matchId)?.tiebreakWinnerSquadId)
      .toBe(drawn.awaySquadId);
    const unchangedFinal = unchanged.fixtures.find(fixture => fixture.round === 2)!;
    expect(new Set([unchangedFinal.homeSquadId, unchangedFinal.awaySquadId]))
      .toEqual(new Set([decided.homeSquadId, drawn.awaySquadId]));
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
      await competitionService.respond(created.competition.id, invite.squad.id,
        { accept: true }, invite.owner.id, responseAt);
    }
    const createFixture = (home: number, away: number) => createMatchService(harness.db).createSquadMatch({
      homeSquadId: invited[home]!.squad.id,
      awaySquadId: invited[away]!.squad.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      durationMin: 90, maxPlayers: null, teamMode: "none", requiredRoles: [], notes: null,
      asOrganizer: true,
    }, organizer.id, {
      competitionId: created.competition.id, round: 1,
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
    const projectedAfterKickoff = await competitionService.get(
      created.competition.id,
      organizer.id,
      new Date(Date.now() + 48 * 60 * 60_000),
    );
    expect(projectedAfterKickoff.competition.status).toBe("cancelled");
    expect(projectedAfterKickoff.fixtures).toHaveLength(0);
    expect((await harness.db.select().from(competitions)
      .where(eq(competitions.id, created.competition.id)))[0])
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
      await competitionService.respond(created.competition.id, invite.squad.id,
        { accept: true }, invite.owner.id, responseAt);
    }
    const fixture = await createMatchService(harness.db).createSquadMatch({
      homeSquadId: invited[0]!.squad.id, awaySquadId: invited[1]!.squad.id,
      venueId: venue.id, kickoffAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      durationMin: 90, maxPlayers: null, teamMode: "none", requiredRoles: [], notes: null,
      asOrganizer: true,
    }, organizer.id, {
      competitionId: created.competition.id, round: 1,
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
