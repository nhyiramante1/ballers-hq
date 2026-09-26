import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts, events, matchPlayers, matches, profiles, squadMembers, squads, userBlocks, users, venues,
} from "@campus-ball/db";

import { createMatchService } from "./service";
import { deleteAccount } from "../account/delete";

describe("organiser handover", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterAll(async () => harness?.close());

  async function seed() {
    const people = await harness.db.insert(users).values(
      ["Home owner", "Home manager", "Away owner", "Candidate", "Bystander", "Home player", "Away player"]
        .map(name => ({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com` })),
    ).returning();
    const [homeOwner, homeManager, awayOwner, candidate, bystander, homePlayer, awayPlayer] = people;
    if (!homeOwner || !homeManager || !awayOwner || !candidate || !bystander || !homePlayer || !awayPlayer) {
      throw new Error("Missing fixture person");
    }
    await harness.db.insert(accounts).values([candidate, bystander].map(person => ({
      id: crypto.randomUUID(), userId: person.id, accountId: crypto.randomUUID(), providerId: "google",
    })));
    await harness.db.insert(profiles).values(people.map(person => ({
      userId: person.id,
      displayName: person.name,
    })));
    const [venue] = await harness.db.insert(venues).values({ name: "Handover pitch", area: "Test", lat: 1, lng: 1 }).returning();
    const [home, away] = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${crypto.randomUUID()}`, createdBy: homeOwner.id },
      { name: "Away", normalizedHandle: `away-${crypto.randomUUID()}`, createdBy: awayOwner.id },
    ]).returning();
    if (!venue || !home || !away) throw new Error("Missing fixture rows");
    await harness.db.insert(squadMembers).values([
      { squadId: home.id, userId: homeOwner.id, role: "owner" },
      { squadId: home.id, userId: homeManager.id, role: "manager" },
      { squadId: home.id, userId: homePlayer.id, role: "member" },
      { squadId: away.id, userId: awayOwner.id, role: "owner" },
      { squadId: away.id, userId: awayPlayer.id, role: "member" },
    ]);
    const [match] = await harness.db.insert(matches).values({
      slug: `handover-${crypto.randomUUID()}`, squadId: home.id, awaySquadId: away.id,
      awaySquadAcceptedAt: new Date(), hostId: homeOwner.id, venueId: venue.id,
      kickoffAt: new Date("2026-10-20T18:00:00Z"), durationMin: 90, minPlayers: 4,
      homeMinPlayers: 2, awayMinPlayers: 2, homeSharesLineup: true, awaySharesLineup: false,
      status: "filling", lineupRevision: 3,
    }).returning();
    if (!match) throw new Error("Missing match");
    await harness.db.insert(matchPlayers).values([
      { matchId: match.id, squadId: home.id, userId: homePlayer.id, rsvp: "in", source: "app", isVerified: true,
        team: "a", lineupPosition: "def", lineupOrdinal: 1 },
      { matchId: match.id, squadId: away.id, userId: awayPlayer.id, rsvp: "in", source: "app", isVerified: true,
        team: "b", lineupPosition: "mid", lineupOrdinal: 1 },
    ]);
    return { homeOwner, homeManager, awayOwner, candidate, bystander, homePlayer, awayPlayer, home, away, match };
  }

  it.each(["homeOwner", "homeManager"] as const)("lets the %s offer and the neutral person accept", async chair => {
    const f = await seed();
    const service = createMatchService(harness.db);
    const offered = await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f[chair].id);
    expect(offered.viewer.canOfferOrganizer).toBe(false);
    await expect(service.offerOrganizer(f.match.id, { organizerId: f.bystander.id }, f[chair].id))
      .rejects.toMatchObject({ code: "validation_failed" });
    const candidateView = await service.get(f.match.id, f.candidate.id);
    expect(candidateView.viewer).toMatchObject({ canAcceptOrganizerOffer: true, isOrganizer: false });

    const rosterBefore = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, f.match.id)).orderBy(matchPlayers.id);
    const assignmentsBefore = rosterBefore.map(({ id, team, lineupPosition, lineupOrdinal }) => ({
      id, team, lineupPosition, lineupOrdinal,
    }));
    const accepted = await service.acceptOrganizerOffer(f.match.id, f.candidate.id);
    expect(accepted).toMatchObject({ organizerId: f.candidate.id, hostId: f.homeOwner.id });
    expect(accepted.viewer).toMatchObject({ isOrganizer: true, canStepDownOrganizer: true });
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject({ organizerUserId: f.candidate.id, organizerOfferUserId: null,
      hostId: f.homeOwner.id, awaySquadAcceptedAt: f.match.awaySquadAcceptedAt,
      homeMinPlayers: 2, awayMinPlayers: 2, homeSharesLineup: true, awaySharesLineup: false,
      lineupRevision: 3, resultRevision: 0 });
    const rosterAfter = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, f.match.id)).orderBy(matchPlayers.id);
    expect(rosterAfter).toEqual(rosterBefore);
    expect(rosterAfter.map(({ id, team, lineupPosition, lineupOrdinal }) => ({
      id, team, lineupPosition, lineupOrdinal,
    }))).toEqual(assignmentsBefore);
  });

  it("clears an offer to a deleted account and leaves fixture state intact", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    const squadsBefore = await harness.db.select().from(squads).orderBy(squads.id);
    const rosterBefore = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, f.match.id)).orderBy(matchPlayers.id);
    const [matchBefore] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(matchBefore?.organizerOfferUserId).toBe(f.candidate.id);

    await deleteAccount(harness.db, { userId: f.candidate.id, now: new Date("2026-09-25T13:00:00Z") });

    const [matchAfter] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(matchAfter).toMatchObject({
      organizerOfferUserId: null,
      organizerUserId: null,
      hostId: matchBefore?.hostId,
      squadId: matchBefore?.squadId,
      awaySquadId: matchBefore?.awaySquadId,
      lineupRevision: matchBefore?.lineupRevision,
    });
    expect(await harness.db.select().from(squads).orderBy(squads.id)).toEqual(squadsBefore);
    expect(await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, f.match.id)).orderBy(matchPlayers.id)).toEqual(rosterBefore);
    await expect(service.get(f.match.id, f.homeOwner.id)).resolves.toMatchObject({
      viewer: { canOfferOrganizer: true },
    });
  });

  it("rolls the offer cleanup back when account deletion fails later", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);

    await expect(deleteAccount(harness.db, {
      userId: f.candidate.id,
      now: new Date("2026-09-25T13:00:00Z"),
      organizerFixtures: [{ matchId: crypto.randomUUID(), action: "cancel" }],
    })).rejects.toMatchObject({ code: "validation_failed" });

    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored?.organizerOfferUserId).toBe(f.candidate.id);
    await expect(service.get(f.match.id, f.candidate.id)).resolves.toMatchObject({
      viewer: { canAcceptOrganizerOffer: true },
    });
  });

  it("refuses an away chair, bystander, either squad member, and a blocked candidate at offer time", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    for (const actor of [f.awayOwner, f.bystander]) {
      await expect(service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, actor.id))
        .rejects.toMatchObject({ code: "forbidden" });
    }
    for (const member of [f.homePlayer, f.awayPlayer]) {
      await expect(service.offerOrganizer(f.match.id, { organizerId: member.id }, f.homeOwner.id))
        .rejects.toMatchObject({ code: "validation_failed" });
    }
    await harness.db.insert(userBlocks).values({ blockerId: f.candidate.id, blockedUserId: f.homeOwner.id });
    await expect(service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id))
      .rejects.toMatchObject({ code: "validation_failed" });
  });

  it("does not expose the pending offer to a bystander and only the offered person can accept", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    await expect(service.get(f.match.id, f.bystander.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(service.acceptOrganizerOffer(f.match.id, f.bystander.id)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("rejects a suspended candidate without occupying the organiser-offer slot", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await harness.db.update(profiles).set({ suspendedAt: new Date() })
      .where(eq(profiles.userId, f.candidate.id));

    await expect(service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id))
      .rejects.toMatchObject({ code: "validation_failed" });
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored?.organizerOfferUserId).toBeNull();
  });

  it("rechecks a suspended offered candidate and lets the chair replace the stale offer", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    await harness.db.update(profiles).set({ suspendedAt: new Date() })
      .where(eq(profiles.userId, f.candidate.id));

    await expect(service.get(f.match.id, f.candidate.id)).resolves.toMatchObject({
      viewer: { canAcceptOrganizerOffer: false },
    });
    await expect(service.acceptOrganizerOffer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(service.get(f.match.id, f.homeOwner.id)).resolves.toMatchObject({
      viewer: { canOfferOrganizer: true },
    });
    await service.offerOrganizer(f.match.id, { organizerId: f.bystander.id }, f.homeOwner.id);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored?.organizerOfferUserId).toBe(f.bystander.id);
  });

  it("closes handover across cancellation, suspension, and later membership", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);

    await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, f.away.id));
    await expect(service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id))
      .rejects.toMatchObject({ code: "not_found" });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]
      ?.organizerOfferUserId).toBeNull();
    await harness.db.update(squads).set({ suspendedAt: null }).where(eq(squads.id, f.away.id));

    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    await harness.db.insert(squadMembers).values({
      squadId: f.away.id, userId: f.candidate.id, role: "member",
    });
    await expect(service.acceptOrganizerOffer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "validation_failed" });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, f.away.id), eq(squadMembers.userId, f.candidate.id),
    ));

    await harness.db.update(matches).set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(matches.id, f.match.id));
    await expect(service.acceptOrganizerOffer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("lets the accepted organiser step down before a result and restores the two-seat authority", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    await service.acceptOrganizerOffer(f.match.id, f.candidate.id);
    const trailAt = new Date("2026-09-25T12:30:00.000Z");
    await harness.db.insert(events).values({
      matchId: f.match.id,
      kind: "match.kickoff_changed",
      userId: f.candidate.id,
      createdAt: trailAt,
    });
    await expect(service.get(f.match.id, f.candidate.id)).resolves.toMatchObject({
      organizerTrail: [{
        kind: "kickoff_changed",
        occurredAt: trailAt.toISOString(),
        actorName: f.candidate.name,
        squadName: null,
      }],
    });
    const steppedDown = await service.stepDownOrganizer(f.match.id, f.candidate.id);
    expect(steppedDown).toMatchObject({ organizerId: null, hostId: f.homeOwner.id });
    expect(steppedDown.viewer.isOrganizer).toBe(false);
    expect(steppedDown).toMatchObject({
      organizerName: null,
      organizerSquadContacts: null,
      organizerCheckInCounts: null,
      organizerTeamSheets: null,
      organizerTrail: null,
    });
    await expect(service.get(f.match.id, f.candidate.id)).rejects.toMatchObject({ code: "not_found" });
    const homeView = await service.get(f.match.id, f.homeOwner.id);
    expect(homeView).toMatchObject({ organizerTrail: null, viewer: { canManageMatch: true } });

    await harness.db.update(matches).set({
      organizerUserId: f.candidate.id,
      status: "cancelled",
      cancelledAt: new Date(),
      homeSquadAcceptedAt: new Date(),
    }).where(eq(matches.id, f.match.id));
    await expect(service.stepDownOrganizer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "validation_failed" });

    const reportedAt = new Date();
    await harness.db.update(matches).set({ organizerUserId: f.candidate.id, status: "filling", cancelledAt: null,
      homeSquadAcceptedAt: reportedAt, resultRevision: 1, resultOutcome: "draw",
      resultReportedAt: reportedAt, resultChallengeClosesAt: new Date(reportedAt.getTime() + 60_000) })
      .where(eq(matches.id, f.match.id));
    await expect(service.stepDownOrganizer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "validation_failed" });
  });
});
