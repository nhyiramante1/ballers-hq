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
});
