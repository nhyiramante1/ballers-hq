import { describe, expect, it } from "vitest";
import { createFixtureState, createMockApi } from "./index";

/**
 * The mock is the specification the server has to agree with — CB-22 exists because the two
 * drifted, and §2 rule 3 now requires them to move in the same commit. These assert on the
 * implementation that can actually be driven end to end, which the server cannot be until
 * `apps/web/src/server` has a database harness.
 *
 * **These read through `listPushTokens`, which is why it exists.** The first version of this
 * file asserted on the seed object and passed for a reason that had nothing to do with the
 * behaviour: `createMockApi` clones its seed, so the registrations went to the clone and the
 * assertions inspected an untouched original. A test that cannot observe what it claims to
 * check is the shape this board keeps rejecting, and it nearly shipped here.
 */
const IOS = { token: "device-abc", platform: "ios" } as const;
const FIXTURE_NOW = new Date("2026-08-12T15:00:00.000Z").toISOString();

describe("mock push token registration", () => {
  it("returns what it recorded rather than an acknowledgement", async () => {
    const api = createMockApi();

    await expect(api.registerPushToken(IOS)).resolves.toEqual({
      token: "device-abc",
      platform: "ios",
      lastSeenAt: FIXTURE_NOW,
    });
  });

  it("stores the device against the signed-in player", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);

    await api.registerPushToken(IOS);

    expect(api.listPushTokens()).toEqual([
      { token: "device-abc", platform: "ios", userId: seed.currentUserId, lastSeenAt: FIXTURE_NOW },
    ]);
  });

  it("is idempotent, because a client re-registers on every launch", async () => {
    const api = createMockApi();

    await api.registerPushToken(IOS);
    await api.registerPushToken(IOS);

    // One device, one row. A second entry here is a second notification on the same phone.
    expect(api.listPushTokens()).toHaveLength(1);
  });

  /**
   * Added at the review gate: this was the third vacuous case the branch told me to assume
   * was there, and it was.
   *
   * Deleting `existing.lastSeenAt = lastSeenAt` from the mock's update path left all five
   * original tests green. The gap is precise — the insert path's timestamp is asserted
   * twice, but nothing covered the *update* path, so re-registration could silently stop
   * refreshing and no test would notice.
   *
   * It matters because `lastSeenAt` is the field this change argued for by name: a
   * registration that quietly stops refreshing is how push goes dead with no error
   * anywhere, which makes a stale timestamp the only signal that a device has gone. A
   * feature justified by a field deserves a test on the path that maintains it.
   */
  it("refreshes lastSeenAt when a device re-registers", async () => {
    const api = createMockApi();
    await api.registerPushToken(IOS);

    const later = new Date("2026-08-13T09:30:00.000Z");
    api.advanceTo(later);
    await api.registerPushToken(IOS);

    expect(api.listPushTokens()).toHaveLength(1);
    expect(api.listPushTokens()[0]?.lastSeenAt).toBe(later.toISOString());
  });

  /**
   * The case the whole design turns on, and the reason registration is keyed on the token
   * rather than the user.
   *
   * A device token outlives whoever is signed in on it: sign out, hand the phone over, let
   * someone else sign in, and the same token now belongs to a different person. If the
   * previous owner stayed attached, their reminders would arrive on someone else's lock
   * screen.
   */
  it("moves a device to the account that registered it last", async () => {
    const seed = createFixtureState();
    const alice = seed.players[0]?.id ?? "";
    const bob = seed.players[1]?.id ?? "";
    expect(alice).not.toBe(bob);

    const api = createMockApi({ ...seed, currentUserId: alice });
    await api.registerPushToken(IOS);
    expect(api.listPushTokens()[0]?.userId).toBe(alice);

    /**
     * **The device's existing registration has to be carried in, and this is the whole
     * test.** The mock fixes `currentUserId` at construction, so a sign-out and a different
     * sign-in is a second instance — and seeding that instance with an *empty* token list
     * makes it take the insert path, never the update path. An earlier version of this test
     * did exactly that: the reassignment line could be deleted and all five tests still
     * passed. Mutation-checking is what found it.
     */
    const handedOver = createMockApi({
      ...seed,
      currentUserId: bob,
      pushTokens: api.listPushTokens(),
    });
    await handedOver.registerPushToken(IOS);

    const rows = handedOver.listPushTokens();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.userId).toBe(bob);
  });

  it("refuses a registration with nobody signed in", async () => {
    const seed = createFixtureState();
    const api = createMockApi({ ...seed, currentUserId: "nobody" });

    await expect(api.registerPushToken(IOS)).rejects.toThrow("No signed-in player");
    expect(api.listPushTokens()).toHaveLength(0);
  });
});
