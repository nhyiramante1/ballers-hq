import { describe, expect, it } from "vitest";

import { ApiClientError, createFixtureState, createMockApi, createReviewFixtureState } from "./index";
import { DEMO_SECOND_SQUAD_NAME, DEMO_SQUAD_NAME, LEGACY_SQUAD_HANDLE } from "../squad";

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiClientError);
  await promise.catch((error: unknown) => {
    expect((error as ApiClientError).code).toBe(code);
  });
}

describe("listMySquads", () => {
  it("lists the squad the fixture puts everybody in", async () => {
    const api = createMockApi();

    const squads = await api.listMySquads();

    expect(squads).toHaveLength(1);
    expect(squads[0]).toMatchObject({
      name: DEMO_SQUAD_NAME,
      handle: LEGACY_SQUAD_HANDLE,
      isArchived: false,
    });
  });

  /**
   * **Kept from `codex-new/cv-147-demo-squad-renames`**, which built CV-147 in parallel and is not
   * the version that shipped. The names here are this repo's; the *test* is theirs, and it is the
   * better idea: it pins each demo squad's name and handle together, which is what makes the
   * "renamed the display name, left the handle alone" claim checkable rather than asserted.
   */
  it("uses fictional display names without changing the demo squads' stable handles", async () => {
    const squads = await createMockApi(createReviewFixtureState()).listMySquads();

    expect(squads.map(({ name, handle }) => ({ name, handle }))).toEqual([
      { name: DEMO_SQUAD_NAME, handle: LEGACY_SQUAD_HANDLE },
      { name: DEMO_SECOND_SQUAD_NAME, handle: "eastside-united" },
    ]);
  });

  /**
   * `memberCount` is derived from membership rather than stored beside it, so joining moves
   * it. A stored count is the duplication CN-16 tracks and would be wrong the first time
   * anybody joined.
   */
  it("counts members rather than reporting a stored number", async () => {
    const seed = createFixtureState();
    const before = seed.squads[0]!.memberIds.length;
    seed.squads[0]!.memberIds = seed.squads[0]!.memberIds.slice(0, before - 1);
    const api = createMockApi(seed);

    const [squad] = await api.listMySquads();

    expect(squad!.memberCount).toBe(before - 1);
  });

  it("omits a squad the viewer does not belong to", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.memberIds = seed.squads[0]!.memberIds.filter((id) => id !== seed.currentUserId);
    const api = createMockApi(seed);

    await expect(api.listMySquads()).resolves.toEqual([]);
  });

  it("still returns a private squad to its own member", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.visibility = "private";

    await expect(createMockApi(seed).listMySquads()).resolves.toEqual([
      expect.objectContaining({ visibility: "private" }),
    ]);
  });

  it("does not recover a suspended squad through the member-only list", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.suspendedAt = seed.now.toISOString();

    await expect(createMockApi(seed).listMySquads()).resolves.toEqual([]);
  });

  /**
   * `isOwner` is viewer-relative, so the same squad answers differently to two people. That
   * is the point of carrying it on the wire rather than shipping an `ownerId` for each
   * surface to compare — a rule re-derived per screen is how `canApproveGuest` drifted from
   * the server in CV-30.
   */
  it("says isOwner only to the creator", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.createdBy = seed.currentUserId;
    const asOwner = await createMockApi(seed).listMySquads();
    expect(asOwner[0]!.isOwner).toBe(true);

    const other = createFixtureState();
    other.squads[0]!.createdBy = "10000000-0000-4000-8000-000000000009";
    const asMember = await createMockApi(other).listMySquads();
    expect(asMember[0]!.isOwner).toBe(false);
  });
});

describe("searchSquads", () => {
  /**
   * **The search term must match the name and NOT the handle, or this test stops testing itself.**
   * `searchSquads` matches `name` OR `handle`. CV-147 renamed the demo squad to `DEMO_SQUAD_NAME`
   * while deliberately keeping `LEGACY_SQUAD_HANDLE` — so the old term "calvin" went on passing
   * here by matching `calvin-ballers`, and a test titled "finds a squad by name" was exercising
   * the handle path instead. "riverside" appears in the name and not in the handle, which is what
   * makes a pass mean something.
   */
  it("finds a squad by name, case-insensitively", async () => {
    const api = createMockApi();

    const results = await api.searchSquads("riverside");

    expect(results.map((squad) => squad.handle)).toEqual([LEGACY_SQUAD_HANDLE]);
  });

  it("finds it by handle too", async () => {
    const api = createMockApi();

    await expect(api.searchSquads(LEGACY_SQUAD_HANDLE)).resolves.toHaveLength(1);
  });

  /**
   * The narrower shape is a privacy decision, not a convenience: search answers a stranger,
   * so it carries a name, a handle and a size and nothing about who is in it. Asserting the
   * exact key set means widening it later has to be deliberate — which is how
   * `publicMatchSchema` was nearly widened by accident in CB-12.
   */
  it("returns only safe discovery data", async () => {
    const api = createMockApi();

    const [result] = await api.searchSquads("riverside");

    expect(Object.keys(result!).sort()).toEqual(["crest", "handle", "id", "memberCount", "name"]);
  });

  it("returns nothing for an empty query rather than every squad", async () => {
    const api = createMockApi();

    await expect(api.searchSquads("   ")).resolves.toEqual([]);
  });

  /**
   * An archived squad cannot be joined, so listing it offers a door that does not open —
   * the dead-control failure this codebase keeps rejecting.
   */
  it("hides an archived squad, because joining one is refused", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.archivedAt = "2026-08-01T00:00:00.000Z";
    const api = createMockApi(seed);

    await expect(api.searchSquads("riverside")).resolves.toEqual([]);
  });

  it("hides a private squad while leaving a public squad discoverable", async () => {
    const privateSeed = createFixtureState();
    privateSeed.squads[0]!.visibility = "private";
    await expect(createMockApi(privateSeed).searchSquads("riverside")).resolves.toEqual([]);

    const publicSeed = createFixtureState();
    publicSeed.squads[0]!.visibility = "public";
    await expect(createMockApi(publicSeed).searchSquads("riverside")).resolves.toHaveLength(1);
  });

  it("hides a suspended squad exactly as the production discovery query does", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.suspendedAt = seed.now.toISOString();

    await expect(createMockApi(seed).searchSquads("riverside")).resolves.toEqual([]);
  });
});

describe("popularSquads", () => {
  /** A minimal public squad with no matches — the shape every test below starts from. */
  function idleSquad(seed: ReturnType<typeof createFixtureState>, id: string, memberCount: number) {
    seed.squads.push({
      id,
      name: `Squad ${id}`,
      handle: `squad-${id}`,
      crest: null,
      createdBy: seed.currentUserId,
      memberIds: Array.from({ length: memberCount }, (_, index) => `member-${id}-${index}`),
      memberRoles: {},
      archivedAt: null,
      timezone: "America/Detroit",
      visibility: "public",
      visibilityChangedBy: null,
      visibilityChangedAt: null,
    });
  }

  /** Gives a squad exactly one hosted match, by cloning the fixture's own. */
  function givenAMatch(seed: ReturnType<typeof createFixtureState>, squadId: string, matchId: string) {
    seed.matches.push({
      ...seed.matches[0]!,
      id: matchId,
      slug: matchId,
      squad: { id: squadId, name: `Squad ${squadId}`, timezone: "America/Detroit", crest: null },
    });
  }

  it("returns the fixture's own squad, which has both members and matches", async () => {
    const results = await createMockApi().popularSquads();

    expect(results.map((squad) => squad.handle)).toEqual([LEGACY_SQUAD_HANDLE]);
  });

  /**
   * **The whole point of this function, mutation-checked**: ranking by `memberCount` alone —
   * the version reviewed and rejected while writing this — passes every other test here and
   * fails only this one.
   */
  it("ranks a smaller squad that has played over a bigger one that never has", async () => {
    const seed = createFixtureState();
    seed.squads = [];
    seed.matches = [];
    idleSquad(seed, "big", 10);
    idleSquad(seed, "small", 2);
    givenAMatch(seed, "small", "match-small");

    const results = await createMockApi(seed).popularSquads();

    expect(results.map((squad) => squad.id)).toEqual(["small"]);
  });

  it("excludes a squad that has never hosted a match at all", async () => {
    const seed = createFixtureState();
    seed.squads = [];
    seed.matches = [];
    idleSquad(seed, "never-played", 5);

    await expect(createMockApi(seed).popularSquads()).resolves.toEqual([]);
  });

  it("orders qualifying squads by member count, most first, and respects the limit", async () => {
    const seed = createFixtureState();
    seed.squads = [];
    seed.matches = [];
    for (const [id, memberCount] of [["a", 1], ["b", 3], ["c", 2]] as const) {
      idleSquad(seed, id, memberCount);
      givenAMatch(seed, id, `match-${id}`);
    }

    const results = await createMockApi(seed).popularSquads(2);

    expect(results.map((squad) => squad.id)).toEqual(["b", "c"]);
  });

  it("hides an archived or a private squad, same rule as searchSquads", async () => {
    const seed = createFixtureState();
    idleSquad(seed, "archived", 5);
    givenAMatch(seed, "archived", "match-archived");
    seed.squads.find((squad) => squad.id === "archived")!.archivedAt = "2026-08-01T00:00:00.000Z";

    idleSquad(seed, "private", 5);
    givenAMatch(seed, "private", "match-private");
    seed.squads.find((squad) => squad.id === "private")!.visibility = "private";

    const results = await createMockApi(seed).popularSquads();

    expect(results.map((squad) => squad.id)).not.toContain("archived");
    expect(results.map((squad) => squad.id)).not.toContain("private");
  });
});

describe("createSquad", () => {
  it("creates the squad, joins the creator, and makes them the owner", async () => {
    const api = createMockApi();

    const squad = await api.createSquad({ name: "Monday 5v5s" });

    expect(squad).toMatchObject({
      name: "Monday 5v5s",
      handle: "monday-5v5s",
      memberCount: 1,
      isOwner: true,
      isArchived: false,
    });
    const mine = await api.listMySquads();
    expect(mine.map((entry) => entry.handle)).toContain("monday-5v5s");
  });

  /**
   * CV-138 review: the real server's `createSquad` insert never wrote a submitted crest at
   * all — this mock path already did, which is exactly the "mock agrees with the mistake"
   * shape this board has been burned by before. Pinned here so the two cannot drift apart
   * again silently.
   */
  it("persists a crest offered at creation, rather than discarding it", async () => {
    const api = createMockApi();

    const squad = await api.createSquad({
      name: "Crested FC",
      crest: { id: "lion", primary: "crimson", secondary: "gold" },
    });

    expect(squad.crest).toEqual({ id: "lion", primary: "crimson", secondary: "gold" });
  });

  /**
   * Derived with the same function migration 0001 used to backfill, so the mock and the
   * database cannot disagree about what a name normalises to.
   */
  it("derives the handle rather than taking one", async () => {
    const api = createMockApi();

    const squad = await api.createSquad({ name: "  The Sunday   Crew!! " });

    expect(squad.handle).toBe("the-sunday-crew");
    expect(squad.name).toBe("The Sunday   Crew!!");
  });

  /**
   * Refused rather than suffixed. Inventing `calvin-ballers-2` hands somebody a squad they
   * did not ask to create and makes the two indistinguishable in search — and uniqueness is
   * on the handle rather than the name, per the brief, because the display name may change
   * later while the join target must not.
   */
  it("refuses a name that normalises onto an existing handle", async () => {
    const api = createMockApi();

    await expectCode(api.createSquad({ name: "calvin ballers" }), "validation_failed");
  });

  it("refuses a name with nothing to build a handle from", async () => {
    const api = createMockApi();

    await expectCode(api.createSquad({ name: "!!!" }), "validation_failed");
  });

  it("measures create bounds after trimming, like the production contract", async () => {
    const api = createMockApi();

    await expectCode(api.createSquad({ name: " x " }), "validation_failed");
    await expectCode(api.createSquad({ name: "x".repeat(41) }), "validation_failed");
  });
});

describe("squad lifecycle", () => {
  it("renames only the display name and keeps the stable handle", async () => {
    const api = createMockApi();
    const created = await api.createSquad({ name: "Monday 5v5s" });

    const renamed = await api.renameSquad(created.id, { name: "  Monday Night Football  " });

    expect(renamed).toMatchObject({
      name: "Monday Night Football",
      handle: "monday-5v5s",
      isOwner: true,
      isArchived: false,
    });
  });

  it("allows only the owner to rename or archive", async () => {
    const seed = createFixtureState();
    const squad = seed.squads[0];
    if (!squad) throw new Error("Missing squad fixture");
    squad.createdBy = "10000000-0000-4000-8000-000000000009";
    const api = createMockApi(seed);

    await expectCode(api.renameSquad(squad.id, { name: "New name" }), "forbidden");
    await expectCode(api.archiveSquad(squad.id), "forbidden");
  });

  it("allows owners and managers, but not members, to change visibility", async () => {
    const ownerSeed = createFixtureState();
    await expect(createMockApi(ownerSeed).updateSquadVisibility(
      ownerSeed.squads[0]!.id,
      { visibility: "private" },
    )).resolves.toMatchObject({ visibility: "private" });

    const managerSeed = createFixtureState();
    const managerSquad = managerSeed.squads[0]!;
    managerSquad.createdBy = managerSeed.players[1]!.id;
    managerSquad.memberRoles = {
      [managerSquad.createdBy]: "owner",
      [managerSeed.currentUserId]: "manager",
    };
    await expect(createMockApi(managerSeed).updateSquadVisibility(
      managerSquad.id,
      { visibility: "private" },
    )).resolves.toMatchObject({ viewerRole: "manager", visibility: "private" });

    const memberSeed = createFixtureState();
    const memberSquad = memberSeed.squads[0]!;
    memberSquad.createdBy = memberSeed.players[1]!.id;
    memberSquad.memberRoles = { [memberSquad.createdBy]: "owner" };
    await expectCode(createMockApi(memberSeed).updateSquadVisibility(
      memberSquad.id,
      { visibility: "private" },
    ), "forbidden");
  });

  it("applies the same rename bounds as the production contract", async () => {
    const api = createMockApi();
    const created = await api.createSquad({ name: "Monday 5v5s" });

    await expectCode(api.renameSquad(created.id, { name: "x" }), "validation_failed");
    await expectCode(api.renameSquad(created.id, { name: "x".repeat(41) }), "validation_failed");
  });

  it("archives idempotently while retaining membership", async () => {
    const api = createMockApi();
    const created = await api.createSquad({ name: "Monday 5v5s" });

    const first = await api.archiveSquad(created.id);
    const second = await api.archiveSquad(created.id);

    expect(first).toEqual(second);
    expect(first).toMatchObject({ isArchived: true, memberCount: 1 });
    expect(await api.listMySquads()).toContainEqual(second);
    await expectCode(api.joinSquad(created.id), "squad_archived");
    await expectCode(api.renameSquad(created.id, { name: "Too late" }), "squad_archived");
  });

  it("lets the owner archive the original squad now that membership is explicit", async () => {
    const seed = createFixtureState();
    const squad = seed.squads[0];
    if (!squad) throw new Error("Missing squad fixture");
    squad.createdBy = seed.currentUserId;

    await expect(createMockApi(seed).archiveSquad(squad.id)).resolves.toMatchObject({ isArchived: true });
  });

  it("does not consume an invitation when the squad was archived before acceptance", async () => {
    const seed = createFixtureState();
    const squad = seed.squads[0];
    if (!squad) throw new Error("Missing squad fixture");
    squad.archivedAt = "2026-08-21T12:00:00.000Z";
    seed.squadInvitations.push({
      id: "invitation-archived",
      inviteeId: seed.currentUserId,
      status: "pending",
      view: {
        id: "invitation-archived",
        squad: { id: squad.id, name: squad.name, handle: squad.handle, crest: squad.crest, memberCount: 1 },
        invitedByName: "Owner",
        createdAt: "2026-08-20T12:00:00.000Z",
      },
    });
    const api = createMockApi(seed);

    await expectCode(api.respondToInvitation("invitation-archived", true), "squad_archived");
    await expect(api.listMyInvitations()).resolves.toEqual([]);
  });

  it("closes an invitation addressed to an account when that account is deleted", async () => {
    const seed = createFixtureState();
    const squad = seed.squads[0]!;
    seed.squadInvitations.push({
      id: "invitation-deleted-account",
      inviteeId: seed.currentUserId,
      status: "pending",
      view: {
        id: "invitation-deleted-account",
        squad: {
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest,
          memberCount: squad.memberIds.length,
        },
        invitedByName: "Owner",
        createdAt: seed.now.toISOString(),
      },
    });
    const api = createMockApi(seed);
    await expect(api.listMyInvitations()).resolves.toHaveLength(1);

    await api.deleteAccount();

    await expect(api.listMyInvitations()).resolves.toEqual([]);
  });
});

describe("joinSquad", () => {
  it("joins a public squad immediately", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.memberIds = seed.squads[0]!.memberIds.filter((id) => id !== seed.currentUserId);
    const api = createMockApi(seed);
    const before = seed.squads[0]!.memberIds.length;

    const squad = await api.joinSquad(seed.squads[0]!.id);

    expect(squad.memberCount).toBe(before + 1);
    await expect(api.listMySquads()).resolves.toHaveLength(1);
  });

  /**
   * The database enforces one membership per person with a unique `(squad_id, user_id)`
   * index, and the mock has to agree: a duplicate here would inflate `memberCount` and every
   * screen reading it.
   */
  it("is idempotent, so joining twice is one membership", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.memberIds = seed.squads[0]!.memberIds.filter((id) => id !== seed.currentUserId);
    const api = createMockApi(seed);
    const before = seed.squads[0]!.memberIds.length;

    await api.joinSquad(seed.squads[0]!.id);
    const squad = await api.joinSquad(seed.squads[0]!.id);

    expect(squad.memberCount).toBe(before + 1);
  });

  it("refuses a new direct join to a private squad but keeps an existing member", async () => {
    const outsiderSeed = createFixtureState();
    outsiderSeed.squads[0]!.visibility = "private";
    outsiderSeed.squads[0]!.memberIds = outsiderSeed.squads[0]!.memberIds
      .filter((id) => id !== outsiderSeed.currentUserId);
    await expectCode(
      createMockApi(outsiderSeed).joinSquad(outsiderSeed.squads[0]!.id),
      "forbidden",
    );

    const memberSeed = createFixtureState();
    memberSeed.squads[0]!.visibility = "private";
    await expect(createMockApi(memberSeed).joinSquad(memberSeed.squads[0]!.id))
      .resolves.toMatchObject({ visibility: "private" });
  });

  it("admits an invited player to a private squad only through acceptance", async () => {
    const seed = createFixtureState();
    const squad = seed.squads[0]!;
    squad.visibility = "private";
    squad.memberIds = squad.memberIds.filter((id) => id !== seed.currentUserId);
    seed.squadInvitations.push({
      id: "private-invitation",
      inviteeId: seed.currentUserId,
      status: "pending",
      view: {
        id: "private-invitation",
        squad: { id: squad.id, name: squad.name, handle: squad.handle, crest: squad.crest, memberCount: squad.memberIds.length },
        invitedByName: "Owner",
        createdAt: seed.now.toISOString(),
      },
    });
    const api = createMockApi(seed);

    await expectCode(api.joinSquad(squad.id), "forbidden");
    await api.respondToInvitation("private-invitation", true);
    await expect(api.listMySquads()).resolves.toEqual([
      expect.objectContaining({ id: squad.id, visibility: "private" }),
    ]);
  });

  it("refuses an archived squad", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.archivedAt = "2026-08-01T00:00:00.000Z";
    const api = createMockApi(seed);

    await expectCode(api.joinSquad(seed.squads[0]!.id), "squad_archived");
  });

  it("says squad_not_found for an id that is not there", async () => {
    const api = createMockApi();

    await expectCode(
      api.joinSquad("60000000-0000-4000-8000-000000000999"),
      "squad_not_found",
    );
  });
});

describe("leaveSquad", () => {
  it("removes the membership", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);

    await api.leaveSquad(seed.squads[0]!.id);

    await expect(api.listMySquads()).resolves.toEqual([]);
  });

  /**
   * The rule that matters, mirrored from the server: a hosted match goes to a confirmed
   * player **who is still in the squad**, so leaving does not kill the ball.
   */
  it("hands a hosted match to a confirmed member who stays", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId)!;
    const api = createMockApi(seed);

    const outcome = await api.leaveSquad(seed.squads[0]!.id);

    const entry = outcome.transferred.find((item) => item.matchId === hosted.id);
    expect(entry).toBeDefined();
    expect(entry!.newHostName).not.toMatch(/^[0-9a-f]{8}-/);
    const after = await api.getMatch(hosted.id);
    expect(after.hostId).not.toBe(seed.currentUserId);
  });

  /**
   * And the other half: with nobody left who could take it, the ball is called off with a
   * reason rather than left hosted by somebody who has gone.
   */
  it("cancels with a reason when nobody eligible remains", async () => {
    const seed = createFixtureState();
    const hosted = seed.matches.find((match) => match.hostId === seed.currentUserId)!;
    // Only the leaver is left in the squad, so no heir can be in it.
    seed.squads[0]!.memberIds = [seed.currentUserId];
    const api = createMockApi(seed);

    const outcome = await api.leaveSquad(seed.squads[0]!.id);

    const entry = outcome.cancelled.find((item) => item.matchId === hosted.id);
    expect(entry).toBeDefined();
    expect(entry!.reason).toMatch(/host left the squad/i);
    await expect(api.getMatch(hosted.id)).resolves.toMatchObject({ status: "cancelled" });
  });

  it("refuses somebody who is not in the squad", async () => {
    const seed = createFixtureState();
    seed.squads[0]!.memberIds = seed.squads[0]!.memberIds.filter((id) => id !== seed.currentUserId);
    const api = createMockApi(seed);

    await expectCode(api.leaveSquad(seed.squads[0]!.id), "not_a_squad_member");
  });
});
