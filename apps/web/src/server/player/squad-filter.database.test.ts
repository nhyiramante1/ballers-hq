import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, profiles, squadMembers, squads, users } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPlayerService } from "./service";

/**
 * CV-79's squad filter, against real SQL.
 *
 * **The mock's version cannot make this claim.** It filters a JavaScript array against a set of
 * member ids; this runs an `IN (subquery)` against `squad_members`, and the failure modes are
 * different in kind — a wrong join returns *everybody*, which looks exactly like the unfiltered
 * call the same function still has to support.
 *
 * **That ambiguity is the whole reason this file exists.** The Squad tab and the invite picker
 * now call one route with and without a parameter, so "returns every profile" is either correct
 * or completely wrong depending on an argument. A test that only checked the filtered case
 * passing would not notice the filter being ignored.
 */
describe("the players list, scoped to a squad", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedPerson(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed user");
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    return user;
  }

  async function seedSquad(name: string, memberIds: readonly string[], createdBy: string) {
    const [squad] = await harness.db.insert(squads).values({
      name,
      normalizedHandle: `${name.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
    }).returning();
    if (!squad) throw new Error("failed to seed squad");
    if (memberIds.length > 0) {
      await harness.db.insert(squadMembers).values(
        memberIds.map((userId) => ({ squadId: squad.id, userId })),
      );
    }
    return squad;
  }

  it("returns only that squad's members", async () => {
    const ada = await seedPerson("Ada");
    const grace = await seedPerson("Grace");
    const outsider = await seedPerson("Outsider");
    const squad = await seedSquad("Mandem", [ada.id, grace.id], ada.id);

    const listed = await createPlayerService(harness.db).list(squad.id, ada.id);

    expect(listed.map((player) => player.displayName).sort()).toEqual(["Ada", "Grace"]);
    expect(listed.map((player) => player.displayName)).not.toContain("Outsider");
  });

  /**
   * **The half a filtered-only test cannot see.** If the parameter were ignored the filtered call
   * would return everybody — and so does this one, correctly. Asserting both is what separates
   * "the filter works" from "the filter is never applied".
   */
  it("still returns every registered profile when no squad is asked for", async () => {
    const ada = await seedPerson("Ada");
    await seedPerson("Outsider");
    await seedSquad("Mandem", [ada.id], ada.id);

    const listed = await createPlayerService(harness.db).list();

    expect(listed.map((player) => player.displayName).sort()).toEqual(["Ada", "Outsider"]);
  });

  it("does not offer an anonymised account tombstone in live roster pickers", async () => {
    const deleted = await seedPerson("Deleted");
    await harness.db.delete(accounts).where(eq(accounts.userId, deleted.id));

    await expect(createPlayerService(harness.db).list()).resolves.toEqual([]);
  });

  /** An empty squad has no authorised roster viewer; creator ownership is not membership. */
  it("does not expose an empty squad through its creator id", async () => {
    const ada = await seedPerson("Ada");
    const empty = await seedSquad("Empty", [], ada.id);

    await expect(createPlayerService(harness.db).list(empty.id, ada.id))
      .rejects.toMatchObject({ code: "not_a_squad_member" });
  });

  it("refuses to disclose a squad roster to an authenticated non-member", async () => {
    const owner = await seedPerson("Owner");
    const outsider = await seedPerson("Outsider");
    const squad = await seedSquad("Private roster", [owner.id], owner.id);

    await expect(createPlayerService(harness.db).list(squad.id, outsider.id))
      .rejects.toMatchObject({ code: "not_a_squad_member" });
  });
});
