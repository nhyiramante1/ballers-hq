import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, squadInvitations, squadMembers, squads, userBlocks, users } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  inviteToSquad,
  listMyInvitations,
  listSquadPendingInvitations,
  respondToInvitation,
} from "./invitations";
import { ApiError } from "../errors";

describe("squad invitations against a real database", () => {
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
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user!.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    return user!;
  }

  async function seedSquad(createdBy: string, members: string[]) {
    const [squad] = await harness.db.insert(squads).values({
      name: "Mandem FC",
      normalizedHandle: `mandem-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
    }).returning();
    await harness.db.insert(squadMembers).values(
      members.map((userId) => ({ squadId: squad!.id, userId })),
    );
    return squad!;
  }

  it("shows an invitee the squad and who asked", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);

    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    });

    const invitations = await listMyInvitations(harness.db, invitee.id);
    expect(invitations).toHaveLength(1);
    expect(invitations[0]?.squad.name).toBe("Mandem FC");
    expect(invitations[0]?.invitedByName).toBe("Host");
    expect(invitations[0]?.squad.memberCount).toBe(1);
  });

  it("shows squad members the pending invitations their squad sent", async () => {
    const host = await seedUser("Host");
    const teammate = await seedUser("Teammate");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id, teammate.id]);
    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: teammate.id, inviteeId: invitee.id,
    });

    const pending = await listSquadPendingInvitations(harness.db, {
      squadId: squad.id,
      viewerId: host.id,
    });

    expect(pending).toHaveLength(1);
    expect(pending[0]?.invitee).toMatchObject({ id: invitee.id, displayName: "Invitee" });
  });

  it("does not expose a squad's pending invitations to a non-member", async () => {
    const host = await seedUser("Host");
    const outsider = await seedUser("Outsider");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    });

    await expect(listSquadPendingInvitations(harness.db, {
      squadId: squad.id,
      viewerId: outsider.id,
    })).rejects.toMatchObject({ code: "not_a_squad_member" });
  });

  /**
   * **The whole point of the feature.** An invitation must not put anybody in a squad; only an
   * acceptance does. If this ever passes with the membership already present, invitations have
   * become the thing the owner declined.
   */
  it("does not make anybody a member until they accept", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);

    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    });

    const before = await harness.db.select().from(squadMembers)
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, invitee.id)));
    expect(before).toHaveLength(0);

    const [invitation] = await listMyInvitations(harness.db, invitee.id);
    await respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: true,
    });

    const after = await harness.db.select().from(squadMembers)
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, invitee.id)));
    expect(after).toHaveLength(1);
  });

  /** "X joined your squad" (owner, 2026-10-01): accepting tells the squad; declining tells nobody. */
  it("returns a join notice for the rest of the squad when an invitation is accepted", async () => {
    const host = await seedUser("Host");
    const teammate = await seedUser("Teammate");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id, teammate.id]);
    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);

    const { notification } = await respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: true,
    });

    expect(notification).toEqual({
      squadId: squad.id,
      squadName: "Mandem FC",
      joinerName: "Invitee",
      memberIds: [host.id, teammate.id].sort(),
    });
  });

  it("returns no join notice for a decline", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);

    const { notification } = await respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: false,
    });

    expect(notification).toBeNull();
  });

  it("acceptance remains the admission path when the squad is private", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await harness.db.update(squads).set({ visibility: "private" })
      .where(eq(squads.id, squad.id));
    await inviteToSquad(harness.db, {
      squadId: squad.id,
      inviterId: host.id,
      inviteeId: invitee.id,
    });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);

    await respondToInvitation(harness.db, {
      invitationId: invitation!.id,
      userId: invitee.id,
      accept: true,
    });

    await expect(harness.db.select().from(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id),
      eq(squadMembers.userId, invitee.id),
    ))).resolves.toHaveLength(1);
  });

  it("cannot accept after the invitee deletes their account", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);
    await harness.db.delete(accounts).where(eq(accounts.userId, invitee.id));

    await expect(respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: true,
    })).rejects.toMatchObject({ code: "not_found" });
    expect(await harness.db.select().from(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, invitee.id),
    ))).toHaveLength(0);
  });

  it("records a decline instead of deleting it, so nobody is asked on a loop", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);

    await respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: false,
    });

    expect(await listMyInvitations(harness.db, invitee.id)).toEqual([]);
    const [row] = await harness.db.select().from(squadInvitations)
      .where(eq(squadInvitations.id, invitation!.id));
    expect(row?.status).toBe("declined");
    expect(row?.respondedAt).not.toBeNull();
  });

  /** A decline answers one request, not every future one. The unique index makes this the only way. */
  it("lets somebody be invited again after declining", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });
    const [first] = await listMyInvitations(harness.db, invitee.id);
    await respondToInvitation(harness.db, {
      invitationId: first!.id, userId: invitee.id, accept: false,
    });

    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });

    expect(await listMyInvitations(harness.db, invitee.id)).toHaveLength(1);
  });

  it("refuses an invite from somebody who is not in the squad", async () => {
    const host = await seedUser("Host");
    const outsider = await seedUser("Outsider");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);

    await expect(inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: outsider.id, inviteeId: invitee.id,
    })).rejects.toThrow(ApiError);
  });

  it("does not create or display invitations for an archived squad", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await harness.db.update(squads).set({ archivedAt: new Date() })
      .where(eq(squads.id, squad.id));

    await expect(inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: invitee.id,
    })).rejects.toMatchObject({ code: "squad_archived" });

    await harness.db.insert(squadInvitations).values({
      squadId: squad.id, inviteeId: invitee.id, invitedBy: host.id, status: "pending",
    });
    await expect(listMyInvitations(harness.db, invitee.id)).resolves.toEqual([]);
  });

  /**
   * **`not_found`, not a refusal.** Telling somebody an invitation exists but is not theirs
   * confirms it exists — the same reasoning the board applied to match reads by a non-member.
   */
  it("tells somebody else's invitation apart from a missing one by saying neither", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const stranger = await seedUser("Stranger");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);

    await expect(respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: stranger.id, accept: true,
    })).rejects.toThrow(/not found/i);
  });

  it("refuses to invite somebody who is already in the squad", async () => {
    const host = await seedUser("Host");
    const member = await seedUser("Member");
    const squad = await seedSquad(host.id, [host.id, member.id]);

    await expect(inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: member.id,
    })).rejects.toThrow(ApiError);
  });

  it("refuses a missing or deleted invitee as a player instead of leaking a database error", async () => {
    const host = await seedUser("Host");
    const deleted = await seedUser("Deleted");
    const squad = await seedSquad(host.id, [host.id]);
    await harness.db.delete(accounts).where(eq(accounts.userId, deleted.id));

    await expect(inviteToSquad(harness.db, {
      squadId: squad.id, inviterId: host.id, inviteeId: deleted.id,
    })).rejects.toMatchObject({ code: "not_found" });
  });

  it("refuses direct invitations when either person has blocked the other", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await harness.db.insert(userBlocks).values({ blockerId: invitee.id, blockedUserId: host.id });

    await expect(inviteToSquad(harness.db, {
      squadId: squad.id,
      inviterId: host.id,
      inviteeId: invitee.id,
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(harness.db.select().from(squadInvitations)).resolves.toHaveLength(0);
  });

  it("refuses a second answer to the same invitation", async () => {
    const host = await seedUser("Host");
    const invitee = await seedUser("Invitee");
    const squad = await seedSquad(host.id, [host.id]);
    await inviteToSquad(harness.db, { squadId: squad.id, inviterId: host.id, inviteeId: invitee.id });
    const [invitation] = await listMyInvitations(harness.db, invitee.id);
    await respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: true,
    });

    await expect(respondToInvitation(harness.db, {
      invitationId: invitation!.id, userId: invitee.id, accept: true,
    })).rejects.toThrow(ApiError);
  });
});
