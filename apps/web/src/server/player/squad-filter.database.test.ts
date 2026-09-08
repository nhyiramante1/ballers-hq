import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, profiles, squadMembers, squads, userBlocks, users } from "@campus-ball/db";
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

  async function seedPerson(name: string, visibility: "public" | "private" = "public") {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed user");
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name, visibility });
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
    await seedPerson("Outsider");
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
  it("still returns every visible registered profile when no squad is asked for", async () => {
    const ada = await seedPerson("Ada");
    await seedPerson("Outsider");
    await seedSquad("Mandem", [ada.id], ada.id);

    const listed = await createPlayerService(harness.db).list();

    expect(listed.map((player) => player.displayName).sort()).toEqual(["Ada", "Outsider"]);
  });

  /**
   * **CV-165. A block hides one person from one direction, and these two tests are that sentence.**
   *
   * The test replaced here was called *"removes both sides of a block"* and seeded one row read by
   * one viewer, so it only ever exercised the direction below. **It would have passed unchanged
   * against a service that filtered both directions or only this one** — which is why the
   * behaviour the owner reported as broken could ship green.
   */
  it("hides someone who blocked the viewer, from discovery and the squad roster", async () => {
    const ada = await seedPerson("Ada");
    const grace = await seedPerson("Grace");
    const squad = await seedSquad("Mandem", [ada.id, grace.id], ada.id);
    await harness.db.insert(userBlocks).values({ blockerId: grace.id, blockedUserId: ada.id });

    await expect(createPlayerService(harness.db).list(squad.id, ada.id))
      .resolves.toEqual([expect.objectContaining({ id: ada.id })]);
    await expect(createPlayerService(harness.db).list(undefined, ada.id))
      .resolves.toEqual([expect.objectContaining({ id: ada.id })]);
  });

  /**
   * **The direction CV-165 reverses, and the one the owner reported twice.** Ada blocked Grace, so
   * Ada keeps seeing Grace: the profile is the only screen that can lift a block, and excluding her
   * made the block permanent once a shared match aged out. It also made this squad of two report
   * one, which is *"the squad number is a lie"*.
   *
   * **Asserted together with the test above deliberately.** Either one alone passes against a
   * service that has the direction backwards; only the pair pins which way round it goes, and
   * getting it backwards would tell Grace she had been blocked.
   */
  it("keeps someone the viewer blocked in discovery and in the squad roster", async () => {
    const ada = await seedPerson("Ada");
    const grace = await seedPerson("Grace");
    const squad = await seedSquad("Mandem", [ada.id, grace.id], ada.id);
    await harness.db.insert(userBlocks).values({ blockerId: ada.id, blockedUserId: grace.id });

    expect((await createPlayerService(harness.db).list(squad.id, ada.id)).map((row) => row.id).sort())
      .toEqual([ada.id, grace.id].sort());
    expect((await createPlayerService(harness.db).list(undefined, ada.id)).map((row) => row.id).sort())
      .toEqual([ada.id, grace.id].sort());
  });

  /**
   * **Grace must not be able to tell.** The same single block row, read from the blocked person's
   * side: Ada disappears, exactly as she did before CV-165. A symmetric implementation would hand
   * Grace back a name that had vanished, and a name reappearing is itself the disclosure the
   * product has never made.
   */
  it("still hides the blocker from the person they blocked", async () => {
    const ada = await seedPerson("Ada");
    const grace = await seedPerson("Grace");
    const squad = await seedSquad("Mandem", [ada.id, grace.id], ada.id);
    await harness.db.insert(userBlocks).values({ blockerId: ada.id, blockedUserId: grace.id });

    await expect(createPlayerService(harness.db).list(squad.id, grace.id))
      .resolves.toEqual([expect.objectContaining({ id: grace.id })]);
    await expect(createPlayerService(harness.db).list(undefined, grace.id))
      .resolves.toEqual([expect.objectContaining({ id: grace.id })]);
  });

  it("does not return suspended profiles in either discovery mode", async () => {
    const ada = await seedPerson("Ada");
    const suspended = await seedPerson("Suspended");
    const squad = await seedSquad("Mandem", [ada.id, suspended.id], ada.id);
    await harness.db.update(profiles).set({ suspendedAt: new Date() })
      .where(eq(profiles.userId, suspended.id));

    expect((await createPlayerService(harness.db).list(squad.id, ada.id)).map((row) => row.id))
      .toEqual([ada.id]);
    expect((await createPlayerService(harness.db).list(undefined, ada.id)).map((row) => row.id))
      .toEqual([ada.id]);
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

  it("hides a private profile from an unrelated viewer in discovery and direct reads", async () => {
    const viewer = await seedPerson("Viewer");
    const privatePlayer = await seedPerson("Private Player", "private");

    expect((await createPlayerService(harness.db).list(undefined, viewer.id)).map((row) => row.id))
      .not.toContain(privatePlayer.id);
    await expect(createPlayerService(harness.db).get(privatePlayer.id, viewer.id))
      .rejects.toMatchObject({ code: "not_found" });
  });

  it("keeps a private profile visible to itself and an active squadmate", async () => {
    const privatePlayer = await seedPerson("Private Player", "private");
    const squadmate = await seedPerson("Squadmate");
    await seedSquad("Shared", [privatePlayer.id, squadmate.id], privatePlayer.id);
    const service = createPlayerService(harness.db);

    await expect(service.get(privatePlayer.id, privatePlayer.id))
      .resolves.toMatchObject({ id: privatePlayer.id });
    await expect(service.get(privatePlayer.id, squadmate.id))
      .resolves.toMatchObject({ id: privatePlayer.id });
    expect((await service.list(undefined, squadmate.id)).map((row) => row.id))
      .toContain(privatePlayer.id);
  });

  it("does not let an archived shared squad grant private-profile visibility", async () => {
    const privatePlayer = await seedPerson("Private Player", "private");
    const formerSquadmate = await seedPerson("Former Squadmate");
    const squad = await seedSquad("Archived", [privatePlayer.id, formerSquadmate.id], privatePlayer.id);
    await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, squad.id));

    await expect(createPlayerService(harness.db).get(privatePlayer.id, formerSquadmate.id))
      .rejects.toMatchObject({ code: "not_found" });
  });
});
