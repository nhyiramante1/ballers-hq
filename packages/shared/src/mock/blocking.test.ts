import { describe, expect, it } from "vitest";

import { createFixtureState } from "./fixtures";
import { createMockApi } from "./index";

/**
 * **CV-156.** The mock recorded blocks in an array nothing read, so a block in the demo had no
 * visible effect while production hid the identity on every roster. These pin the parity, not the
 * storage: what matters is that a blocked person stops being identifiable.
 */
describe("blocking hides identity in the demo, as production does", () => {
  async function rosterFor(api: ReturnType<typeof createMockApi>, matchId: string) {
    return (await api.getMatch(matchId)).players;
  }

  it("replaces the name and strips the identifying fields once blocked", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const match = seed.matches.find((entry) => entry.players.some((p) => p.userId !== null));
    if (!match) throw new Error("fixture needs a match with a registered player");
    const target = (await rosterFor(api, match.id)).find((p) => p.userId !== null && p.userId !== seed.currentUserId);
    if (!target?.userId) throw new Error("fixture needs another registered player");

    expect(target.displayName).not.toBe("Blocked player");

    await api.blockUser(target.userId);
    const after = (await rosterFor(api, match.id)).find((p) => p.id === target.id);

    expect(after).toMatchObject({
      displayName: "Blocked player",
      avatarUrl: null,
      rating: null,
      jerseyNo: null,
      preferredPositions: [],
    });
  });

  it("restores the identity when the block is lifted", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const match = seed.matches.find((entry) => entry.players.some((p) => p.userId !== null));
    const target = (await rosterFor(api, match!.id)).find((p) => p.userId !== null && p.userId !== seed.currentUserId);
    const original = target!.displayName;

    await api.blockUser(target!.userId!);
    await api.unblockUser(target!.userId!);
    const after = (await rosterFor(api, match!.id)).find((p) => p.id === target!.id);

    expect(after?.displayName).toBe(original);
  });

  /**
   * **CV-165 reverses CV-156's P1, and this test is the reversal.** It previously asserted the
   * blocked player was *dropped* from all three lists, to honour a confirmation alert promising
   * you would no longer see each other. **The alert was what was wrong.** Excluding made the
   * block permanent — the profile is the only screen that reads `listUserBlocks`, so once a shared
   * match aged out there was no route back to it — and it made squad counts lie.
   *
   * Kept as an inversion rather than deleted: the paths CV-156 found were the right paths, and
   * this is the file that says out loud which way they are meant to point.
   */
  it("keeps a blocked player in search, the player list and the squad list", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const target = (await api.listPlayers()).find((p) => p.id !== seed.currentUserId);
    if (!target) throw new Error("fixture needs another player");
    const squad = seed.squads.find((s) => s.memberIds.includes(seed.currentUserId) && s.memberIds.includes(target.id));
    if (!squad) throw new Error("fixture needs a shared squad");
    const term = target.displayName.slice(0, 4);
    const membersBefore = (await api.listSquadMembers(squad.id)).length;

    await api.blockUser(target.id);

    expect((await api.listPlayers()).some((p) => p.id === target.id)).toBe(true);
    expect((await api.searchPlayers(term)).some((p) => p.id === target.id)).toBe(true);
    expect((await api.listSquadMembers(squad.id)).some((m) => m.player.id === target.id)).toBe(true);
    expect((await api.listPlayers(squad.id)).some((p) => p.id === target.id)).toBe(true);

    /**
     * **The owner's second complaint, asserted directly:** *"when I block a player it reduces the
     * number of players shown in the squad which is a lie."* Membership is a fact about the squad,
     * not about who the viewer blocked, so the total must not move.
     */
    expect((await api.listSquadMembers(squad.id)).length).toBe(membersBefore);
  });

  /**
   * **Reachability is the whole point of CV-165**, so it gets its own assertion rather than being
   * implied by the row's presence. Search is the route to the profile, and the profile is the only
   * screen that can lift a block.
   */
  it("leaves a blocked player reachable through search, so the block can be undone", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const target = (await api.listPlayers()).find((p) => p.id !== seed.currentUserId);
    if (!target) throw new Error("fixture needs another player");

    await api.blockUser(target.id);
    const found = (await api.searchPlayers(target.displayName.slice(0, 4))).find((p) => p.id === target.id);
    if (!found) throw new Error("a blocked player must remain findable");

    expect(await api.getPlayer(found.id)).toMatchObject({ id: target.id });
    await api.unblockUser(found.id);
    expect((await api.listUserBlocks()).some((b) => b.blockedUserId === target.id)).toBe(false);
  });
});
