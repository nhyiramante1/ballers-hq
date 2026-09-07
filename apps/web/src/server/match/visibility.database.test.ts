import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matchPlayers, matches, squadMembers, squads, userBlocks, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createMatchService } from "./service";
import { ApiError } from "../errors";

/**
 * CB-35 — the squad boundary, against real SQL.
 *
 * **This is a privacy boundary, so the test that matters is the one that fails open.** Every
 * assertion here is written so that a *missing* filter makes it fail: a stranger who can see
 * the match, a roster member who cannot. A test that only checked the member's happy path
 * would have passed against the unscoped `list()` this replaces, which returned every
 * published match in the system to every signed-in caller.
 */
describe("match visibility against a real database", () => {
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
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    return user!;
  }

  async function seedSquad(createdBy: string, memberIds: string[]) {
    const [squad] = await harness.db.insert(squads).values({
      name: "Squad",
      normalizedHandle: `squad-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
    }).returning();
    await harness.db.insert(squadMembers).values(
      memberIds.map((userId) => ({ squadId: squad!.id, userId })),
    );
    return squad!;
  }

  async function seedMatch(squadId: string, hostId: string) {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId,
      hostId,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 4,
      status: "filling",
    }).returning();
    await harness.db.insert(matchPlayers).values({
      matchId: match!.id,
      userId: hostId,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });
    return match!;
  }

  /** A squad the viewer is in, and a separate one they are a stranger to. */
  async function twoSquads() {
    const insider = await seedUser("Insider");
    const outsider = await seedUser("Outsider");
    const squadmate = await seedUser("Squadmate");
    const mine = await seedSquad(insider.id, [insider.id, squadmate.id]);
    const theirs = await seedSquad(outsider.id, [outsider.id]);
    return {
      insider,
      outsider,
      /**
       * **Hosted by a squadmate, and the viewer is not on its roster** — so squad membership
       * is the *only* clause that can make it visible.
       *
       * My first version used a match the insider hosted, which passes through the host and
       * roster clauses and would have passed with squad scoping removed entirely. Mutation
       * found that; the name said "in my own squad" and the assertion did not require it.
       */
      squadmateMatch: await seedMatch(mine.id, squadmate.id),
      myMatch: await seedMatch(mine.id, insider.id),
      theirMatch: await seedMatch(theirs.id, outsider.id),
      theirSquadId: theirs.id,
    };
  }

  it("lists a squadmate's match I am not on the roster of", async () => {
    const { insider, squadmateMatch } = await twoSquads();

    const listed = await createMatchService(harness.db).list(insider.id);

    expect(listed.map((match) => match.id)).toContain(squadmateMatch.id);
  });

  it("lists a match I host", async () => {
    const { insider, myMatch } = await twoSquads();

    const listed = await createMatchService(harness.db).list(insider.id);

    expect(listed.map((match) => match.id)).toContain(myMatch.id);
  });

  /** The gap itself. Before this change, this id was in the list. */
  it("does not list another squad's match", async () => {
    const { insider, theirMatch } = await twoSquads();

    const listed = await createMatchService(harness.db).list(insider.id);

    expect(listed.map((match) => match.id)).not.toContain(theirMatch.id);
  });

  /**
   * The half that makes membership alone the wrong rule. Somebody who joined a match from
   * another squad still holds a roster row, and hiding it would make a match they are playing
   * in vanish from their own screen — CV-39, which was a live defect, caused by the fix for
   * this one.
   */
  it("lists another squad's match when I am on its roster", async () => {
    const { insider, theirMatch } = await twoSquads();
    await harness.db.insert(matchPlayers).values({
      matchId: theirMatch.id,
      userId: insider.id,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });

    const listed = await createMatchService(harness.db).list(insider.id);

    expect(listed.map((match) => match.id)).toContain(theirMatch.id);
  });

  /**
   * Enumeration and direct reads close together. Fixing `list` alone would leave the roster —
   * names, avatars, attendance, check-in — one `getMatch` away for anybody holding an id.
   */
  it("refuses a direct read of another squad's match", async () => {
    const { insider, theirMatch } = await twoSquads();

    await expect(createMatchService(harness.db).get(theirMatch.id, insider.id))
      .rejects.toThrow(ApiError);
  });

  it("refuses the same match by slug, so a shared link is not a way around it", async () => {
    const { insider, theirMatch } = await twoSquads();

    await expect(createMatchService(harness.db).getBySlug(theirMatch.slug, insider.id))
      .rejects.toThrow(ApiError);
  });

  /**
   * `not_found`, never `403`. A 403 would confirm both that the id exists and which squad it
   * belongs to — `searchSquads` answers non-members with 403 deliberately, because a squad's
   * existence is searchable and not a secret, and a match is the opposite case.
   */
  it("refuses with not_found rather than a code that confirms the match exists", async () => {
    const { insider, theirMatch } = await twoSquads();

    await createMatchService(harness.db).get(theirMatch.id, insider.id).catch((error: unknown) => {
      expect((error as ApiError).code).toBe("not_found");
    });
    expect.assertions(1);
  });

  it("still shows a host their own match", async () => {
    const { outsider, theirMatch } = await twoSquads();

    const listed = await createMatchService(harness.db).list(outsider.id);

    expect(listed.map((match) => match.id)).toContain(theirMatch.id);
  });

  it("shows a match again once the viewer joins the squad", async () => {
    const { insider, theirMatch, theirSquadId } = await twoSquads();
    await harness.db.insert(squadMembers).values({ squadId: theirSquadId, userId: insider.id });

    const listed = await createMatchService(harness.db).list(insider.id);

    expect(listed.map((match) => match.id)).toContain(theirMatch.id);
  });

  /**
   * **CV-165b. The roster mask is gone, and this test is the inversion.** It asserted the blocked
   * host came back as *"Blocked player"* with the identifying fields nulled. The owner asked for
   * one treatment everywhere — *"show the player by name with a blocked player badge"* — and a
   * roster that renamed people while every list showed them was the second treatment.
   *
   * **The count assertion survives unchanged on purpose.** It was the half of this test that was
   * always right: masking never altered `counts.confirmed`, and neither does removing it. Keeping
   * it here means a future change that starts *excluding* blocked people from rosters fails
   * something, rather than quietly reintroducing CV-165's original defect one surface over.
   */
  it("shows a blocked squadmate by name, and still counts them", async () => {
    const { insider, squadmateMatch } = await twoSquads();
    const [hostRow] = await harness.db.select({ userId: matches.hostId }).from(matches)
      .where(eq(matches.id, squadmateMatch.id));
    await harness.db.insert(userBlocks).values({ blockerId: insider.id, blockedUserId: hostRow!.userId });

    const detail = await createMatchService(harness.db).get(squadmateMatch.id, insider.id);
    const blocked = detail.players.find((player) => player.userId === hostRow!.userId);

    expect(blocked?.displayName).not.toBe("Blocked player");
    expect(detail.counts.confirmed).toBe(1);
  });

  /**
   * **The direction that must not leak, on the roster path — CV-165b.**
   *
   * Lists hide anyone who blocked the viewer, but a roster cannot: they were at the match. That
   * makes the removed mask safety-relevant rather than merely cosmetic. **Had it stayed for this
   * direction only, every surviving "Blocked player" row would necessarily have been somebody who
   * blocked the viewer** — the product's first-ever disclosure that you have been blocked, arrived
   * at by elimination. This pins that the two directions are indistinguishable here.
   */
  it("renders someone who blocked the viewer exactly like anyone else", async () => {
    const { insider, squadmateMatch } = await twoSquads();
    const [hostRow] = await harness.db.select({ userId: matches.hostId }).from(matches)
      .where(eq(matches.id, squadmateMatch.id));
    await harness.db.insert(userBlocks).values({ blockerId: hostRow!.userId, blockedUserId: insider.id });

    const detail = await createMatchService(harness.db).get(squadmateMatch.id, insider.id);
    const blocker = detail.players.find((player) => player.userId === hostRow!.userId);

    expect(blocker?.displayName).not.toBe("Blocked player");
    expect(detail.counts.confirmed).toBe(1);
  });

  it("removes a suspended squad from lists and direct match reads", async () => {
    const { insider, squadmateMatch } = await twoSquads();
    await harness.db.update(squads).set({ suspendedAt: new Date(), suspensionReason: "Moderation" })
      .where(eq(squads.id, squadmateMatch.squadId));

    await expect(createMatchService(harness.db).list(insider.id)).resolves.not.toContainEqual(
      expect.objectContaining({ id: squadmateMatch.id }),
    );
    await expect(createMatchService(harness.db).get(squadmateMatch.id, insider.id))
      .rejects.toMatchObject({ code: "not_found" });
  });
});
