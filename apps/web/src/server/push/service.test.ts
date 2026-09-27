import { describe, expect, it } from "vitest";
import { pushTokenRow } from "./service";

/**
 * The write itself needs a database and `apps/web/src/server` has no harness for one — the
 * gap CB-12 ran into and the one CB-28 will have to close properly. So what is asserted
 * here is the decision the write is handed, not the write.
 *
 * **Said plainly rather than implied:** these tests do not prove a token moves between
 * users in Postgres. They prove the row handed to `onConflictDoUpdate` carries the new
 * owner, which is the half that can be checked without one. The conflict target itself is
 * argued from `schema.ts`'s unique index on `token` and is not under test.
 */
const IOS = { token: "device-abc", platform: "ios" } as const;
const ALICE = "10000000-0000-4000-8000-000000000001";
const BOB = "10000000-0000-4000-8000-000000000002";
const NOW = new Date("2026-08-15T20:00:00.000Z");

describe("push token registration", () => {
  it("stamps the row with the registering user and the server's clock", () => {
    expect(pushTokenRow({ userId: ALICE, input: IOS, now: NOW })).toEqual({
      userId: ALICE,
      token: "device-abc",
      platform: "ios",
      clientBuild: null,
      lastSeenAt: NOW,
    });
  });

  it("remembers header presence so a marked device may follow the stored account mode", () => {
    expect(pushTokenRow({ userId: ALICE, input: IOS, now: NOW, clientBuild: "20" }))
      .toMatchObject({ clientBuild: "20" });
  });

  /**
   * The privacy case, and the reason this feature is keyed on the token.
   *
   * A device outlives whoever is signed in on it. If a second registration of the same
   * token did not carry the new user, the previous owner would stay attached to that device
   * and their reminders would arrive on someone else's lock screen.
   */
  it("carries the new owner when the same device registers under a different account", () => {
    const first = pushTokenRow({ userId: ALICE, input: IOS, now: NOW });
    const second = pushTokenRow({ userId: BOB, input: IOS, now: NOW });

    expect(second.token).toBe(first.token);
    expect(second.userId).toBe(BOB);
    expect(second.userId).not.toBe(first.userId);
  });
});
