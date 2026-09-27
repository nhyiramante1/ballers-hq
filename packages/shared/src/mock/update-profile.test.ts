import { describe, expect, it } from "vitest";

import { myProfileSchema, playerSummarySchema, updateProfileInput } from "../contract";
import { createFixtureState, createMockApi } from "./index";

/**
 * CB-31. Its own file rather than another block in `index.test.ts`, matching
 * `add-player.test.ts` and `remove-player.test.ts`: one operation, one file.
 *
 * **The partial-update semantics are the whole risk here**, not the assignment. A settings
 * screen sends what changed, so the failure this file exists to catch is an omitted field
 * being blanked — silently, on the person's own profile, with no error anywhere.
 */
describe("updateProfile", () => {
  function api() {
    return createMockApi(createFixtureState());
  }

  it("returns a summary that satisfies the frozen contract", async () => {
    const client = api();
    const updated = await client.updateProfile({ displayName: "Renamed" });
    expect(() => playerSummarySchema.parse(updated)).not.toThrow();
    expect(updated.displayName).toBe("Renamed");
  });

  it("persists, rather than echoing the input back", async () => {
    const client = api();
    await client.updateProfile({ jerseyNo: 7 });
    expect((await client.me()).jerseyNo).toBe(7);
  });

  it("uses a changed nickname in match lineups and falls back after it is cleared", async () => {
    const client = api();
    const mine = await client.me();
    const matchId = (await client.listMatches())[0]?.id;
    if (!matchId) throw new Error("Missing fixture match");

    await client.updateProfile({ nickname: "Magic" });
    expect((await client.getMatch(matchId)).players.find((player) => player.userId === mine.id)?.displayName)
      .toBe("Magic");

    await client.updateProfile({ nickname: null });
    expect((await client.getMatch(matchId)).players.find((player) => player.userId === mine.id)?.displayName)
      .toBe(mine.displayName);
  });

  it("starts enabled and persists an explicit notification opt-out", async () => {
    const client = api();
    expect((await client.me()).matchNotificationsEnabled).toBe(true);
    const updated = await client.updateProfile({ matchNotificationsEnabled: false });
    expect(myProfileSchema.parse(updated).matchNotificationsEnabled).toBe(false);
    expect((await client.me()).matchNotificationsEnabled).toBe(false);
  });

  it("defaults cross-squad rating consent off and persists either explicit choice", async () => {
    const client = api();
    expect((await client.me()).allowCrossSquadRatings).toBe(false);
    expect((await client.updateProfile({ allowCrossSquadRatings: true }))
      .allowCrossSquadRatings).toBe(true);
    expect((await client.updateProfile({ allowCrossSquadRatings: false }))
      .allowCrossSquadRatings).toBe(false);
  });

  it("keeps notification preference private from roster responses", async () => {
    const [player] = await api().listPlayers();
    expect(player).toBeDefined();
    expect(player).not.toHaveProperty("matchNotificationsEnabled");
    expect(player).not.toHaveProperty("allowCrossSquadRatings");
    expect(player).not.toHaveProperty("onboardingVersion");
    expect(player).not.toHaveProperty("visibility");
  });

  it("persists profile visibility while keeping the setting out of public summaries", async () => {
    const client = api();
    expect((await client.me()).visibility).toBe("public");
    expect((await client.updateProfile({ visibility: "private" })).visibility).toBe("private");
    expect((await client.me()).visibility).toBe("private");
  });

  it("defaults legacy social handles to Snapchat and persists another platform", async () => {
    const client = api();
    expect(myProfileSchema.parse({ ...(await client.me()), socialPlatform: null }).socialPlatform)
      .toBe("snapchat");
    expect((await client.updateProfile({ socialPlatform: "instagram" })).socialPlatform)
      .toBe("instagram");
    expect((await client.me()).socialPlatform).toBe("instagram");
  });

  it("persists current account-setup completion and rejects invented future versions", async () => {
    const state = createFixtureState();
    const current = state.players.find((player) => player.id === state.currentUserId);
    if (!current) throw new Error("Missing current player fixture");
    current.onboardingVersion = 0;
    const client = createMockApi(state);

    expect((await client.me()).onboardingVersion).toBe(0);
    expect((await client.updateProfile({ onboardingVersion: 1 })).onboardingVersion).toBe(1);
    await expect(client.updateProfile({ onboardingVersion: 2 as never }))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect((await client.me()).onboardingVersion).toBe(1);
  });

  /**
   * The one that matters. Every other field must survive a single-field update, so this
   * asserts the *whole* summary is unchanged apart from the field sent — a per-field
   * assertion would pass while some untouched neighbour was being cleared.
   */
  it("leaves every field the caller did not send exactly as it was", async () => {
    const client = api();
    await client.updateProfile({ allowCrossSquadRatings: true });
    const before = await client.me();
    const after = await client.updateProfile({ displayName: "Only This" });
    expect(after).toEqual({ ...before, displayName: "Only This" });
  });

  it("treats null as clear and undefined as leave alone, which are different instructions", async () => {
    const client = api();
    await client.updateProfile({ jerseyNo: 23, snapHandle: "keeper" });
    await client.updateProfile({ jerseyNo: null });

    const after = await client.me();
    expect(after.jerseyNo).toBeNull();
    // Sent in neither of the two calls that followed it, so it must still be there.
    expect(after.snapHandle).toBe("keeper");
  });

  it("records positions in the order given, because index 0 is the primary", async () => {
    const client = api();
    const updated = await client.updateProfile({ positions: ["mid", "def"] });
    expect(updated.positions).toEqual(["mid", "def"]);
  });

  it("does not alias the caller's array into stored state", async () => {
    const client = api();
    const positions: Array<"fwd" | "def"> = ["fwd"];
    await client.updateProfile({ positions });
    positions.push("def");
    expect((await client.me()).positions).toEqual(["fwd"]);
  });

  /**
   * The schema is the contract's, not this file's opinion — asserted through
   * `updateProfileInput` so the owner's two-position decision has one place it can be
   * checked rather than a literal restated here. Four was the value it shipped with, and
   * nothing ever validated against it.
   */
  it("refuses more than two positions, which is the owner's decision", () => {
    expect(updateProfileInput.safeParse({ positions: ["gk", "def"] }).success)
      .toBe(true);
    expect(
      updateProfileInput.safeParse({ positions: ["gk", "def", "mid"] })
        .success,
    ).toBe(false);
  });

  it("refuses the same position as both primary and secondary", () => {
    expect(updateProfileInput.safeParse({ positions: ["gk", "gk"] }).success)
      .toBe(false);
  });

  it("refuses an empty update body's display name rather than storing a blank", () => {
    expect(updateProfileInput.safeParse({ displayName: "" }).success).toBe(false);
  });

  it("refuses an invented social platform", () => {
    expect(updateProfileInput.safeParse({ socialPlatform: "tiktok" }).success).toBe(false);
  });
});
