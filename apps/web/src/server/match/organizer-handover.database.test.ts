import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, matchPlayers, matches, squadMembers, squads, userBlocks, users, venues } from "@campus-ball/db";

import { createMatchService } from "./service";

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
      { matchId: match.id, squadId: home.id, userId: homePlayer.id, rsvp: "in", source: "app", isVerified: true },
      { matchId: match.id, squadId: away.id, userId: awayPlayer.id, rsvp: "in", source: "app", isVerified: true },
    ]);
    return { homeOwner, homeManager, awayOwner, candidate, bystander, homePlayer, awayPlayer, home, away, match };
  }

  it.each(["homeOwner", "homeManager"] as const)("lets the %s offer and the neutral person accept", async chair => {
    const f = await seed();
    const service = createMatchService(harness.db);
    const offered = await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f[chair].id);
    expect(offered.viewer.canOfferOrganizer).toBe(false);
    const candidateView = await service.get(f.match.id, f.candidate.id);
    expect(candidateView.viewer).toMatchObject({ canAcceptOrganizerOffer: true, isOrganizer: false });

    const accepted = await service.acceptOrganizerOffer(f.match.id, f.candidate.id);
    expect(accepted).toMatchObject({ organizerId: f.candidate.id, hostId: f.homeOwner.id });
    expect(accepted.viewer).toMatchObject({ isOrganizer: true, canStepDownOrganizer: true });
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject({ organizerUserId: f.candidate.id, organizerOfferUserId: null,
      hostId: f.homeOwner.id, awaySquadAcceptedAt: f.match.awaySquadAcceptedAt,
      homeMinPlayers: 2, awayMinPlayers: 2, homeSharesLineup: true, awaySharesLineup: false,
      lineupRevision: 3, resultRevision: 0 });
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id))).toHaveLength(2);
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

  it("lets the accepted organiser step down before a result and restores the two-seat authority", async () => {
    const f = await seed();
    const service = createMatchService(harness.db);
    await service.offerOrganizer(f.match.id, { organizerId: f.candidate.id }, f.homeOwner.id);
    await service.acceptOrganizerOffer(f.match.id, f.candidate.id);
    const steppedDown = await service.stepDownOrganizer(f.match.id, f.candidate.id);
    expect(steppedDown).toMatchObject({ organizerId: null, hostId: f.homeOwner.id });
    expect(steppedDown.viewer.isOrganizer).toBe(false);
    const homeView = await service.get(f.match.id, f.homeOwner.id);
    expect(homeView.viewer.canManageMatch).toBe(true);

    const reportedAt = new Date();
    await harness.db.update(matches).set({ organizerUserId: f.candidate.id,
      homeSquadAcceptedAt: reportedAt, resultRevision: 1, resultOutcome: "draw",
      resultReportedAt: reportedAt, resultChallengeClosesAt: new Date(reportedAt.getTime() + 60_000) })
      .where(eq(matches.id, f.match.id));
    await expect(service.stepDownOrganizer(f.match.id, f.candidate.id))
      .rejects.toMatchObject({ code: "validation_failed" });
  });
});
