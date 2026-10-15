import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, matches, profiles, squadMembers, squads, userBlocks, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  MAX_POPULAR_SQUADS,
  createSquad,
  findPublicSquadByHandle,
  joinSquad,
  joinSquadWithNotice,
  listMySquads,
  popularSquads,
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

  /** Only what `popularSquads`'s "has ever hosted a match" check needs — nothing about the game. */
  async function seedMatch(squadId: string, hostId: string) {
    const [venue] = await harness.db.insert(venues).values({
      name: "Test Field",
      area: "Test Area",
      lat: 42.9,
      lng: -85.6,
      checkinRadiusM: 100,
    }).returning();
    await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId,
      hostId,
      venueId: venue!.id,
      kickoffAt: new Date(),
      minPlayers: 1,
    });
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
     * **CV-138 review finding, same shape as the timezone comment above.** The insert never
     * wrote a submitted crest at all — the picker's choice was silently discarded on every
     * real creation while the mock, which does `crest: input.crest ?? null`, worked fine.
     * Exercises the call site, not `squadCrest()`'s own already-tested assembly rule.
     */
    it("persists a crest offered at creation, rather than discarding it", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Crested FC", crest: { id: "lion", primary: "crimson", secondary: "gold" } },
      });

      expect(squad.crest).toEqual({ id: "lion", primary: "crimson", secondary: "gold" });
      // Read back through a second path, so this cannot pass on the returned object alone.
      const [listed] = await listMySquads(harness.db, owner.id);
      expect(listed?.crest).toEqual({ id: "lion", primary: "crimson", secondary: "gold" });
    });

    it("leaves a squad on initials when no crest is offered", async () => {
      const owner = await seedUser("Owner");

      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Plain FC" } });

      expect(squad.crest).toBeNull();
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

    it("refuses an objectionable name before creating either squad or membership", async () => {
      const owner = await seedUser("Owner");

      await expect(
        createSquad(harness.db, { userId: owner.id, input: { name: "sh1t club" } }),
      ).rejects.toMatchObject({ code: "validation_failed" });
      await expect(harness.db.select().from(squads)).resolves.toHaveLength(0);
      await expect(harness.db.select().from(squadMembers)).resolves.toHaveLength(0);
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

      expect(Object.keys(result!).sort()).toEqual(["crest", "handle", "id", "memberCount", "name"]);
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

    it("treats SQL wildcard characters as text rather than as an all-squads query", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await createSquad(harness.db, { userId: owner.id, input: { name: "Monday 5v5s" } });

      await expect(searchSquads(harness.db, "%")).resolves.toEqual([]);
      await expect(searchSquads(harness.db, "_")).resolves.toEqual([]);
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

  describe("findPublicSquadByHandle", () => {
    it("returns the exact public shape, including the live member count and assembled crest", async () => {
      const owner = await seedUser("Link Owner");
      const member = await seedUser("Link Member");
      const squad = await createSquad(harness.db, {
        userId: owner.id,
        input: {
          name: "Link United",
          crest: { id: "lion", primary: "crimson", secondary: "gold" },
        },
      });
      await joinSquad(harness.db, { squadId: squad.id, userId: member.id });

      await expect(findPublicSquadByHandle(harness.db, "link-united")).resolves.toEqual({
        id: squad.id,
        name: "Link United",
        handle: "link-united",
        memberCount: 2,
        crest: { id: "lion", primary: "crimson", secondary: "gold" },
      });
      // A hand-typed or re-cased link reads by the rule that made the handle.
      await expect(findPublicSquadByHandle(harness.db, "Link-United")).resolves.toMatchObject({ id: squad.id });
      await expect(findPublicSquadByHandle(harness.db, "link united")).resolves.toMatchObject({ id: squad.id });
    });

    it("collapses private, archived, suspended and unknown handles to byte-identical output", async () => {
      const owner = await seedUser("Closed Link Owner");
      const privateSquad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Private Link" },
      });
      const archivedSquad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Archived Link" },
      });
      const suspendedSquad = await createSquad(harness.db, {
        userId: owner.id,
        input: { name: "Suspended Link" },
      });
      await harness.db.update(squads).set({ visibility: "private" })
        .where(eq(squads.id, privateSquad.id));
      await harness.db.update(squads).set({ archivedAt: new Date() })
        .where(eq(squads.id, archivedSquad.id));
      await harness.db.update(squads).set({ suspendedAt: new Date() })
        .where(eq(squads.id, suspendedSquad.id));

      const closed = await Promise.all([
        "private-link",
        "archived-link",
        "suspended-link",
        "unknown-link",
        "Private-Link",
        "---",
      ].map(async (handle) => JSON.stringify(await findPublicSquadByHandle(harness.db, handle))));

      expect(new Set(closed)).toEqual(new Set(["null"]));
    });
  });

  describe("popularSquads", () => {
    /**
     * **The whole point of this function, mutation-checked**: a squad with more members but
     * zero matches must rank below a smaller squad that has actually played. Ordering by
     * `memberCount` alone — the version reviewed and rejected while writing this — passes every
     * other test here and fails only this one.
     */
    it("ranks a smaller squad that has played over a bigger one that never has", async () => {
      const bigOwner = await seedUser("Big Owner");
      const bigJoiner1 = await seedUser("Big Joiner 1");
      const bigJoiner2 = await seedUser("Big Joiner 2");
      const big = await createSquad(harness.db, { userId: bigOwner.id, input: { name: "Big Idle Squad" } });
      await joinSquad(harness.db, { squadId: big.id, userId: bigJoiner1.id });
      await joinSquad(harness.db, { squadId: big.id, userId: bigJoiner2.id });

      const smallOwner = await seedUser("Small Owner");
      const small = await createSquad(harness.db, { userId: smallOwner.id, input: { name: "Small Active Squad" } });
      await seedMatch(small.id, smallOwner.id);

      const results = await popularSquads(harness.db);

      expect(results.map((squad) => squad.id)).toEqual([small.id]);
    });

    it("excludes a squad that has never hosted a match at all", async () => {
      const owner = await seedUser("Owner");
      await createSquad(harness.db, { userId: owner.id, input: { name: "Never Played FC" } });

      await expect(popularSquads(harness.db)).resolves.toEqual([]);
    });

    it("orders qualifying squads by member count, most first", async () => {
      const oneOwner = await seedUser("One Owner");
      const one = await createSquad(harness.db, { userId: oneOwner.id, input: { name: "One Member Squad" } });
      await seedMatch(one.id, oneOwner.id);

      const threeOwner = await seedUser("Three Owner");
      const threeJoiner1 = await seedUser("Three Joiner 1");
      const threeJoiner2 = await seedUser("Three Joiner 2");
      const three = await createSquad(harness.db, { userId: threeOwner.id, input: { name: "Three Member Squad" } });
      await joinSquad(harness.db, { squadId: three.id, userId: threeJoiner1.id });
      await joinSquad(harness.db, { squadId: three.id, userId: threeJoiner2.id });
      await seedMatch(three.id, threeOwner.id);

      const results = await popularSquads(harness.db);

      expect(results.map((squad) => squad.id)).toEqual([three.id, one.id]);
    });

    it("hides an archived or a private squad, same rule as searchSquads", async () => {
      const archivedOwner = await seedUser("Archived Owner");
      const archived = await createSquad(harness.db, { userId: archivedOwner.id, input: { name: "Archived Squad" } });
      await seedMatch(archived.id, archivedOwner.id);
      await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, archived.id));

      const privateOwner = await seedUser("Private Owner");
      const priv = await createSquad(harness.db, { userId: privateOwner.id, input: { name: "Private Squad" } });
      await seedMatch(priv.id, privateOwner.id);
      await harness.db.update(squads).set({ visibility: "private" }).where(eq(squads.id, priv.id));

      await expect(popularSquads(harness.db)).resolves.toEqual([]);
    });

    it("respects the limit argument", async () => {
      for (const name of ["Squad A", "Squad B", "Squad C", "Squad D"]) {
        const owner = await seedUser(`${name} Owner`);
        const squad = await createSquad(harness.db, { userId: owner.id, input: { name } });
        await seedMatch(squad.id, owner.id);
      }

      await expect(popularSquads(harness.db, 2)).resolves.toHaveLength(2);
      await expect(popularSquads(harness.db)).resolves.toHaveLength(3);
    });

    /** Same shape check `searchSquads` runs — a stranger's row, never a roster. */
    it("returns only safe discovery data", async () => {
      const owner = await seedUser("Owner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      await seedMatch(squad.id, owner.id);

      const [result] = await popularSquads(harness.db);

      expect(Object.keys(result!).sort()).toEqual(["crest", "handle", "id", "memberCount", "name"]);
    });

    /** The maximum valid query-param limit still crosses the real SQL boundary. */
    it("accepts the maximum bounded limit at the SQL boundary", async () => {
      await expect(popularSquads(harness.db, MAX_POPULAR_SQUADS)).resolves.toBeInstanceOf(Array);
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

  /**
   * **"X joined your squad" — owner, 2026-10-01.** The notice is settled inside the joining
   * transaction and only exists when this request created the membership.
   */
  describe("joinSquadWithNotice", () => {
    async function squadWithMembers(...names: string[]) {
      const owner = await seedUser("Owner");
      const squad = await createSquad(harness.db, { userId: owner.id, input: { name: "Calvin Ballers" } });
      const members = [];
      for (const name of names) {
        const member = await seedUser(name);
        await joinSquad(harness.db, { squadId: squad.id, userId: member.id });
        members.push(member);
      }
      return { owner, squad, members };
    }

    it("names the new member to every other live member", async () => {
      const { owner, squad, members } = await squadWithMembers("Ama", "Kofi");
      const joiner = await seedUser("Yaw");

      const { squad: joined, notification } = await joinSquadWithNotice(harness.db, {
        squadId: squad.id, userId: joiner.id,
      });

      expect(joined.memberCount).toBe(4);
      expect(notification).toEqual({
        squadId: squad.id,
        squadName: "Calvin Ballers",
        joinerName: "Yaw",
        memberIds: [owner.id, ...members.map((member) => member.id)].sort(),
      });
    });

    it("tells nobody when the person was already a member", async () => {
      const { squad, members } = await squadWithMembers("Ama");

      const again = await joinSquadWithNotice(harness.db, { squadId: squad.id, userId: members[0]!.id });

      expect(again.notification).toBeNull();
    });

    it("leaves out members on either side of a block with the new member", async () => {
      const { owner, squad, members } = await squadWithMembers("Ama", "Kofi", "Esi");
      const [blockedTheJoiner, blockedByJoiner, unrelated] = members;
      const joiner = await seedUser("Yaw");
      await harness.db.insert(userBlocks).values([
        { blockerId: blockedTheJoiner!.id, blockedUserId: joiner.id },
        { blockerId: joiner.id, blockedUserId: blockedByJoiner!.id },
      ]);

      const { notification } = await joinSquadWithNotice(harness.db, { squadId: squad.id, userId: joiner.id });

      expect(notification?.memberIds).toEqual([owner.id, unrelated!.id].sort());
    });

    it("skips a deleted member's tombstone", async () => {
      const { owner, squad, members } = await squadWithMembers("Ama");
      await harness.db.delete(accounts).where(eq(accounts.userId, members[0]!.id));
      const joiner = await seedUser("Yaw");

      const { notification } = await joinSquadWithNotice(harness.db, { squadId: squad.id, userId: joiner.id });

      expect(notification?.memberIds).toEqual([owner.id]);
    });

    it("uses the profile display name before the account name", async () => {
      const { squad } = await squadWithMembers();
      const joiner = await seedUser("Account Name");
      await harness.db.insert(profiles).values({ userId: joiner.id, displayName: "Shown Name" });

      const { notification } = await joinSquadWithNotice(harness.db, { squadId: squad.id, userId: joiner.id });

      expect(notification?.joinerName).toBe("Shown Name");
    });
  });
});
