import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, squadMembers, squads, users } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  createSquad,
  isUniqueConstraintViolation,
  joinSquad,
  listMySquads,
  searchSquads,
} from "./membership";
import { ApiError } from "../errors";

/**
 * CB-34's four operations, against real SQL.
 *
 * The mock's versions are tested in `packages/shared`, and that is not the same claim: the
 * mock filters arrays while these run `ilike`, a correlated count subquery, a unique index
 * and an `onConflictDoNothing`. Those are the parts that can be wrong in ways no array can
 * reproduce.
 */
describe("squad membership against a real database", () => {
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

  describe("createSquad", () => {
    it("creates the squad and joins the creator in one go", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Monday 5v5s" } });

      expect(squad).toMatchObject({
        name: "Monday 5v5s", handle: "monday-5v5s", memberCount: 1, isOwner: true,
        isArchived: false, visibility: "public",
      });
      // A squad whose creator is not a member is one they would have to find in search and
      // join themselves, and `listMySquads` would not show it until they did.
      await expect(listMySquads(harness.db, owner.id)).resolves.toHaveLength(1);
    });

    /**
     * **These exercise the CALL SITE, not the rule.** `resolveSquadTimeZone` has its own unit
     * tests and they all passed while squad creation ignored the offer entirely -- replacing
     * the call with a hardcoded "America/Detroit" kept the whole suite green. A Ghanaian squad
     * would have been seated in Michigan and nothing would have said so.
     */
    it("seats the squad in the zone the creator offered", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Accra Ballers", timezone: "Africa/Accra" },
      });

      expect(squad.timezone).toBe("Africa/Accra");
      // Read back through a second path, so this cannot pass on the returned object alone.
      const [listed] = await listMySquads(harness.db, owner.id);
      expect(listed?.timezone).toBe("Africa/Accra");
    });

    it("falls back to the default zone rather than refusing an unusable one", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Nowhere FC", timezone: "Mars/Olympus_Mons" },
      });

      // A device reporting a zone this runtime cannot parse is a reason to seat the squad
      // somewhere readable, not a reason to fail the creation.
      expect(squad.timezone).toBe("America/Detroit");
    });

    it("defaults the zone when a client offers none", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Old Client FC" } });

      expect(squad.timezone).toBe("America/Detroit");
    });

    it("trims display whitespace before storing the squad", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "  Monday 5v5s  " },
      });

      expect(squad).toMatchObject({ name: "Monday 5v5s", handle: "monday-5v5s" });
    });

    it("refuses a name that normalises onto an existing handle", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await expect(
        createSquad(harness.db, { userId: owner.id, input: { name: "calvin   ballers" } }),
      ).rejects.toThrow(ApiError);
    });

    /**
     * The transaction property: a refused create leaves no squad behind. Without it a
     * collision could leave an orphan row that nobody is a member of and search would list.
     */
    it("writes nothing when the handle collides", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await expect(
        createSquad(harness.db, { userId: owner.id, input: { name: "CALVIN BALLERS" } }),
      ).rejects.toThrow(ApiError);

      const rows = await harness.db.select().from(squads);
      expect(rows).toHaveLength(1);
    });

    it("refuses a name with nothing to build a handle from", async () => {
      const owner = await seedUser("Owner");

      await expect(
        createSquad(harness.db, { userId: owner.id, input: { name: "!!!" } }),
      ).rejects.toThrow(ApiError);
    });

    it("refuses an objectionable name before creating either squad or membership", async () => {
      const owner = await seedUser("Owner");

      await expect(
        createSquad(harness.db, { userId: owner.id, input: { name: "sh1t club" } }),
      ).rejects.toMatchObject({ code: "validation_failed" });
      await expect(harness.db.select().from(squads)).resolves.toHaveLength(0);
      await expect(harness.db.select().from(squadMembers)).resolves.toHaveLength(0);
    });

    it("recognises the database race loser so it can receive the normal collision error", () => {
      expect(isUniqueConstraintViolation({ code: "23505" })).toBe(true);
      expect(isUniqueConstraintViolation({ code: "40P01" })).toBe(false);
      expect(isUniqueConstraintViolation(new Error("boom"))).toBe(false);
    });
  });

  describe("listMySquads", () => {
    it("counts members with the database rather than a stored number", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await joinSquad(harness.db, { squadId: squad.id, userId: joiner.id });

      const [mine] = await listMySquads(harness.db, owner.id);
      expect(mine!.memberCount).toBe(2);
    });

    it("does not count an old anonymised membership as a live squad member", async () => {
      const owner = await seedUser("Owner");
      const deleted = await seedUser("Deleted");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await joinSquad(harness.db, { squadId: squad.id, userId: deleted.id });
      // Reproduce a tombstone left by the older account-deletion implementation.
      await harness.db.delete(accounts).where(eq(accounts.userId, deleted.id));

      const [mine] = await listMySquads(harness.db, owner.id);
      expect(mine?.memberCount).toBe(1);
    });

    it("omits squads the viewer is not in", async () => {
      const owner = await seedUser("Owner");
      const stranger = await seedUser("Stranger");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await expect(listMySquads(harness.db, stranger.id)).resolves.toEqual([]);
    });

    /** Viewer-relative, so the same row answers differently to two people. */
    it("says isOwner only to the creator", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await joinSquad(harness.db, { squadId: squad.id, userId: joiner.id });

      const [asOwner] = await listMySquads(harness.db, owner.id);
      const [asJoiner] = await listMySquads(harness.db, joiner.id);

      expect(asOwner!.isOwner).toBe(true);
      expect(asJoiner!.isOwner).toBe(false);
    });
  });

  describe("searchSquads", () => {
    it("matches on name, case-insensitively", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await expect(searchSquads(harness.db, "CALVIN")).resolves.toHaveLength(1);
    });

    it("matches on handle too", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Monday 5v5s" } });

      await expect(searchSquads(harness.db, "monday-5")).resolves.toHaveLength(1);
    });

    /**
     * The privacy shape, asserted as an exact key set so widening it later has to be
     * deliberate. Search answers a stranger: a name, a handle and a size, never a roster.
     */
    it("returns only safe discovery data", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      const [result] = await searchSquads(harness.db, "calvin");

      expect(Object.keys(result!).sort()).toEqual(["handle", "id", "memberCount", "name"]);
    });

    /**
     * CV-134. The search row is the evidence a stranger uses before joining. The member view
     * already counted correctly, while the discovery path once rendered `0 members` for a
     * populated squad and revealed the real count only after membership changed the surface.
     */
    it("reports the existing membership count before the searcher joins", async () => {
      const owner = await seedUser("Owner");
      const searcher = await seedUser("Searcher");
      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Mandem FC" },
      });
      await harness.db.insert(accounts).values({
        id: crypto.randomUUID(),
        userId: owner.id,
        accountId: `apple-${crypto.randomUUID()}`,
        providerId: "apple",
      });
      for (let index = 1; index < 7; index += 1) {
        const member = await seedUser(`Member ${index}`);
        await joinSquad(harness.db, { squadId: squad.id, userId: member.id });
      }

      const [result] = await searchSquads(harness.db, "mandem");

      expect(result?.memberCount).toBe(7);
      await joinSquad(harness.db, { squadId: squad.id, userId: searcher.id });
      await expect(listMySquads(harness.db, searcher.id)).resolves.toEqual([
        expect.objectContaining({ memberCount: 8 }),
      ]);
    });

    it("returns nothing for an empty query rather than every squad", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await expect(searchSquads(harness.db, "   ")).resolves.toEqual([]);
    });

    it("treats SQL wildcard characters as text rather than as an all-squads query", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await createSquad(harness.db, { userId: owner.id, input: { name: "Monday 5v5s" } });

      await expect(searchSquads(harness.db, "%")).resolves.toEqual([]);
      await expect(searchSquads(harness.db, "_")).resolves.toEqual([]);
    });

    it("bounds the search query before it reaches SQL", async () => {
      await expect(searchSquads(harness.db, "x".repeat(41)))
        .rejects.toMatchObject({ code: "validation_failed" });
    });

    it("hides an archived squad, because joining one is refused", async () => {
      const owner = await seedUser("Owner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, squad.id));

      await expect(searchSquads(harness.db, "calvin")).resolves.toEqual([]);
    });

    it("hides a private squad while keeping it visible to its members", async () => {
      const owner = await seedUser("Owner");
      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Calvin Ballers" },
      });
      await harness.db.update(squads).set({ visibility: "private" })
        .where(eq(squads.id, squad.id));

      await expect(searchSquads(harness.db, "calvin")).resolves.toEqual([]);
      await expect(listMySquads(harness.db, owner.id)).resolves.toEqual([
        expect.objectContaining({ id: squad.id, visibility: "private" }),
      ]);
    });
  });

  describe("joinSquad", () => {
    it("joins a public squad immediately", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      const joined = await joinSquad(harness.db, { squadId: squad.id, userId: joiner.id });

      expect(joined.memberCount).toBe(2);
      expect(joined.isOwner).toBe(false);
    });

    it("does not recreate squad membership for a deleted account", async () => {
      const owner = await seedUser("Owner");
      const deleted = await seedUser("Deleted");
      const squad = await createSquad(harness.db, {
        userId: owner.id, input: { name: "Calvin Ballers" },
      });
      await harness.db.delete(accounts).where(eq(accounts.userId, deleted.id));

      await expect(joinSquad(harness.db, { squadId: squad.id, userId: deleted.id }))
        .rejects.toMatchObject({ code: "not_found" });
      expect(await harness.db.select().from(squadMembers)
        .where(eq(squadMembers.userId, deleted.id))).toHaveLength(0);
    });

    /**
     * **The case the database settles and an array cannot.** `schema.ts` declares a unique
     * `(squad_id, user_id)` index and this relies on `onConflictDoNothing` rather than a
     * read-then-write, because two simultaneous joins can both pass a read.
     */
    it("is idempotent, so joining twice is one membership row", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });

      await joinSquad(harness.db, { squadId: squad.id, userId: joiner.id });
      const second = await joinSquad(harness.db, { squadId: squad.id, userId: joiner.id });

      expect(second.memberCount).toBe(2);
      const rows = await harness.db.select().from(squadMembers).where(eq(squadMembers.squadId, squad.id));
      expect(rows).toHaveLength(2);
    });

    it("refuses a new direct join to a private squad but remains idempotent for a member", async () => {
      const owner = await seedUser("Owner");
      const outsider = await seedUser("Outsider");
      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Invite Only FC" },
      });
      await harness.db.update(squads).set({ visibility: "private" })
        .where(eq(squads.id, squad.id));

      await expect(joinSquad(harness.db, { squadId: squad.id, userId: outsider.id }))
        .rejects.toMatchObject({ code: "forbidden" });
      await expect(joinSquad(harness.db, { squadId: squad.id, userId: owner.id }))
        .resolves.toMatchObject({ memberCount: 1, visibility: "private" });
    });

    it("refuses an archived squad", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, squad.id));

      await expect(joinSquad(harness.db, { squadId: squad.id, userId: joiner.id }))
        .rejects.toThrow(ApiError);
    });

    it("says squad_not_found for an id that is not there", async () => {
      const joiner = await seedUser("Joiner");

      await expect(
        joinSquad(harness.db, { squadId: "60000000-0000-4000-8000-000000000999", userId: joiner.id }),
      ).rejects.toThrow(ApiError);
    });
  });
});
