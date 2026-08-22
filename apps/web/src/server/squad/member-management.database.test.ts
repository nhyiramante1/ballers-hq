import { accounts, profiles, users } from "@campus-ball/db";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createSquad, joinSquad } from "./membership";
import { listSquadMembers, removeSquadMember, updateSquadMemberRole } from "./member-management";

describe("squad member management against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => { await harness?.close(); });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("User insert returned no row");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(), userId: user.id, providerId: "google", accountId: crypto.randomUUID(),
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  it("enforces owner/manager/member authority and returns the private role roster", async () => {
    const owner = await seedUser("Owner");
    const manager = await seedUser("Manager");
    const member = await seedUser("Member");
    const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Role Test FC" } });
    await joinSquad(harness.db, { squadId: squad.id, userId: manager.id });
    await joinSquad(harness.db, { squadId: squad.id, userId: member.id });

    let roster = await updateSquadMemberRole(harness.db, {
      squadId: squad.id, actorId: owner.id, userId: manager.id, role: "manager",
    });
    expect(roster.map((row) => [row.player.displayName, row.role])).toEqual([
      ["Manager", "manager"], ["Member", "member"], ["Owner", "owner"],
    ]);

    await expect(updateSquadMemberRole(harness.db, {
      squadId: squad.id, actorId: manager.id, userId: member.id, role: "manager",
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(removeSquadMember(harness.db, {
      squadId: squad.id, actorId: manager.id, userId: owner.id,
    })).rejects.toMatchObject({ code: "validation_failed" });

    roster = await removeSquadMember(harness.db, {
      squadId: squad.id, actorId: manager.id, userId: member.id,
    });
    expect(roster.map((row) => row.player.displayName)).toEqual(["Manager", "Owner"]);
    await expect(listSquadMembers(harness.db, { squadId: squad.id, viewerId: member.id }))
      .rejects.toMatchObject({ code: "not_a_squad_member" });
  });
});
