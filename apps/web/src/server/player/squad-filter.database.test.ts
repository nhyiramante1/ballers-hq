import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { profiles, squadMembers, squads, users } from "@campus-ball/db";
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

    const listed = await createPlayerService(harness.db).list(squad.id);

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

  /** An empty squad is not an error and not everybody — it is nobody. */
  it("returns nobody for a squad with no members", async () => {
    const ada = await seedPerson("Ada");
    const empty = await seedSquad("Empty", [], ada.id);

    expect(await createPlayerService(harness.db).list(empty.id)).toEqual([]);
  });
});
