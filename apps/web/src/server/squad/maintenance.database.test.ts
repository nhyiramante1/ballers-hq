import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  events,
  matches,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE } from "@campus-ball/shared/squad";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createSquad, joinSquad, listMySquads, searchSquads } from "./membership";
import { inviteToSquad, listMyInvitations } from "./invitations";
import { archiveSquad, renameSquad, updateSquadVisibility } from "./maintenance";

describe("squad maintenance against a real database", () => {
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
    if (!user) throw new Error("User insert returned no row");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    return user;
  }

  it("renames only the display name, trims it, and records one event", async () => {
    const owner = await seedUser("Owner");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Monday 5v5s" },
    });

    const first = await renameSquad(harness.db, {
      squadId: squad.id,
      ownerId: owner.id,
      input: { name: "  Monday Night Football  " },
    });
    const second = await renameSquad(harness.db, {
      squadId: squad.id,
      ownerId: owner.id,
      input: { name: "Monday Night Football" },
    });

    expect(first).toEqual(second);
    expect(first).toMatchObject({ name: "Monday Night Football", handle: "monday-5v5s" });
    expect(await harness.db.select().from(events).where(eq(events.kind, "squad.renamed")))
      .toHaveLength(1);
  });

  it("refuses an objectionable rename without changing the squad or audit log", async () => {
    const owner = await seedUser("Owner");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Monday 5v5s" },
    });

    await expect(renameSquad(harness.db, {
      squadId: squad.id,
      ownerId: owner.id,
      input: { name: "s.h.i.t club" },
    })).rejects.toMatchObject({ code: "validation_failed" });

    const [stored] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
    expect(stored?.name).toBe("Monday 5v5s");
    await expect(harness.db.select().from(events).where(eq(events.kind, "squad.renamed")))
      .resolves.toHaveLength(0);
  });

  it("does not mutate when a member who is not the owner tries maintenance", async () => {
    const owner = await seedUser("Owner");
    const member = await seedUser("Member");
    const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Mandem FC" } });
    await joinSquad(harness.db, { squadId: squad.id, userId: member.id });

    await expect(renameSquad(harness.db, {
      squadId: squad.id, ownerId: member.id, input: { name: "Taken over" },
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(archiveSquad(harness.db, {
      squadId: squad.id, ownerId: member.id,
    })).rejects.toMatchObject({ code: "forbidden" });

    const [stored] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
    expect(stored).toMatchObject({ name: "Mandem FC", archivedAt: null });
  });

  it("lets owners and managers change visibility, and records the actor and time", async () => {
    const owner = await seedUser("Owner");
    const manager = await seedUser("Manager");
    const member = await seedUser("Member");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Mandem FC" },
    });
    await joinSquad(harness.db, { squadId: squad.id, userId: manager.id });
    await joinSquad(harness.db, { squadId: squad.id, userId: member.id });
    await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
      eq(squadMembers.squadId, squad.id),
      eq(squadMembers.userId, manager.id),
    ));
    const privateAt = new Date("2026-08-24T14:00:00.000Z");

    const madePrivate = await updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "private" },
      now: privateAt,
    });

    expect(madePrivate.squad).toMatchObject({ visibility: "private", viewerRole: "owner" });
    expect(madePrivate.notification).toEqual({
      memberIds: expect.arrayContaining([manager.id, member.id]),
      squadName: "Mandem FC",
      visibility: "private",
    });
    expect(madePrivate.notification?.memberIds).not.toContain(owner.id);
    await expect(listMySquads(harness.db, manager.id)).resolves.toEqual([
      expect.objectContaining({ id: squad.id, visibility: "private" }),
    ]);
    const [storedPrivate] = await harness.db.select().from(squads)
      .where(eq(squads.id, squad.id));
    expect(storedPrivate).toMatchObject({
      visibility: "private",
      visibilityChangedBy: owner.id,
      visibilityChangedAt: privateAt,
    });

    const madePublic = await updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: manager.id,
      input: { visibility: "public" },
      now: new Date("2026-08-24T14:05:00.000Z"),
    });
    expect(madePublic.squad).toMatchObject({ visibility: "public", viewerRole: "manager" });
    expect(await harness.db.select().from(events)
      .where(eq(events.kind, "squad.visibility_changed"))).toHaveLength(2);
  });

  it("recognizes the recorded creator as owner even without a membership row", async () => {
    const owner = await seedUser("Owner");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Mandem FC" },
    });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id),
      eq(squadMembers.userId, owner.id),
    ));

    await expect(updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "private" },
    })).resolves.toMatchObject({
      squad: { isOwner: true, viewerRole: "owner", visibility: "private" },
    });
  });

  it("authorizes before revealing that a squad is archived", async () => {
    const owner = await seedUser("Owner");
    const outsider = await seedUser("Outsider");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Mandem FC" },
    });
    await archiveSquad(harness.db, { squadId: squad.id, ownerId: owner.id });

    await expect(updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: outsider.id,
      input: { visibility: "private" },
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "private" },
    })).rejects.toMatchObject({ code: "squad_archived" });
  });

  it("reopens direct joining without consuming an outstanding invitation", async () => {
    const owner = await seedUser("Owner");
    const invitee = await seedUser("Invitee");
    const joiner = await seedUser("Joiner");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Mandem FC" },
    });
    await inviteToSquad(harness.db, {
      squadId: squad.id,
      inviterId: owner.id,
      inviteeId: invitee.id,
    });
    await updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "private" },
    });
    await expect(joinSquad(harness.db, { squadId: squad.id, userId: joiner.id }))
      .rejects.toMatchObject({ code: "forbidden" });

    await updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "public" },
    });

    await expect(joinSquad(harness.db, { squadId: squad.id, userId: joiner.id }))
      .resolves.toMatchObject({ visibility: "public" });
    await expect(listMyInvitations(harness.db, invitee.id)).resolves.toHaveLength(1);
  });

  it("rejects an ordinary member and makes a repeated visibility value a no-op", async () => {
    const owner = await seedUser("Owner");
    const member = await seedUser("Member");
    const squad = await createSquad(harness.db, {
      userId: owner.id,
      input: { name: "Mandem FC" },
    });
    await joinSquad(harness.db, { squadId: squad.id, userId: member.id });

    await expect(updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: member.id,
      input: { visibility: "private" },
    })).rejects.toMatchObject({ code: "forbidden" });
    const repeated = await updateSquadVisibility(harness.db, {
      squadId: squad.id,
      actorId: owner.id,
      input: { visibility: "public" },
    });

    expect(repeated.notification).toBeNull();
    expect(await harness.db.select().from(events)
      .where(eq(events.kind, "squad.visibility_changed"))).toHaveLength(0);
    const [stored] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
    expect(stored).toMatchObject({
      visibility: "public",
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    });
  });

  it("archives once, retains history, and closes every new-activity entrance", async () => {
    const owner = await seedUser("Owner");
    const member = await seedUser("Member");
    const outsider = await seedUser("Outsider");
    const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Mandem FC" } });
    await joinSquad(harness.db, { squadId: squad.id, userId: member.id });
    const [venue] = await harness.db.insert(venues).values({
      name: "The Cage", area: "Campus", lat: 42.7, lng: -84.5,
    }).returning();
    if (!venue) throw new Error("Venue insert returned no row");
    const [match] = await harness.db.insert(matches).values({
      slug: `archive-${crypto.randomUUID()}`,
      squadId: squad.id,
      hostId: owner.id,
      venueId: venue.id,
      kickoffAt: new Date("2026-09-01T22:00:00.000Z"),
      minPlayers: 10,
    }).returning();
    if (!match) throw new Error("Match insert returned no row");
    const now = new Date("2026-08-21T12:00:00.000Z");

    const first = await archiveSquad(harness.db, { squadId: squad.id, ownerId: owner.id, now });
    const second = await archiveSquad(harness.db, { squadId: squad.id, ownerId: owner.id, now });

    expect(first).toEqual(second);
    expect(first).toMatchObject({ isArchived: true, memberCount: 2 });
    expect(await harness.db.select().from(squadMembers)
      .where(eq(squadMembers.squadId, squad.id))).toHaveLength(2);
    expect(await harness.db.select().from(matches).where(eq(matches.id, match.id))).toHaveLength(1);
    expect((await listMySquads(harness.db, member.id))[0]).toMatchObject({ isArchived: true });
    await expect(searchSquads(harness.db, "Mandem")).resolves.toEqual([]);
    await expect(joinSquad(harness.db, {
      squadId: squad.id, userId: outsider.id,
    })).rejects.toMatchObject({ code: "squad_archived" });
    await expect(inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: owner.id, inviteeId: outsider.id,
    })).rejects.toMatchObject({ code: "squad_archived" });
    await expect(renameSquad(harness.db, {
      squadId: squad.id, ownerId: owner.id, input: { name: "Too late" },
    })).rejects.toMatchObject({ code: "squad_archived" });
    expect(await harness.db.select().from(events).where(and(
      eq(events.kind, "squad.archived"), eq(events.userId, owner.id),
    ))).toHaveLength(1);
  });

  it("lets the owner archive the original squad now that membership is explicit", async () => {
    const owner = await seedUser("Owner");
    const [legacy] = await harness.db.insert(squads).values({
      name: "Calvin Ballers", normalizedHandle: LEGACY_SQUAD_HANDLE, createdBy: owner.id,
    }).returning();
    if (!legacy) throw new Error("Squad insert returned no row");
    await harness.db.insert(squadMembers).values({ squadId: legacy.id, userId: owner.id });

    await expect(archiveSquad(harness.db, {
      squadId: legacy.id, ownerId: owner.id,
    })).resolves.toMatchObject({ isArchived: true });
  });
});
