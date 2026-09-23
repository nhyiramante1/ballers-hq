import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The ordering guard on `DELETE /api/me`, which is the line between a deletion that failed and
 * one that succeeded and said otherwise.
 *
 * **`apnsSender()` throws by design** when APNs is configured and `APNS_ENVIRONMENT` is missing
 * or misspelled — the board chose explicit-or-nothing so a broken deploy cannot look healthy.
 * The first version of this route evaluated it as an argument *after* `deleteAccount` had
 * committed, so one environment typo turned an irreversible deletion into a failure response,
 * and what somebody does with a failure is try it again. Found by OG reviewing `f6832ef`.
 *
 * **The identical composition was found and fixed one route away.** `reminder/route.ts` says so
 * in a comment and `send-guard.test.ts` keeps it fixed; this file is that test's shape applied
 * to the second occurrence.
 *
 * Mocked at the module boundary rather than run against a database: what is asserted is the
 * *order* the route does things in, and a real database would add setup that can fail for
 * reasons unrelated to the claim.
 */
const deleteAccount = vi.fn();
const notifyAccountDeletion = vi.fn();
const apnsSender = vi.fn();
const qstashClientFromEnv = vi.fn();
const cancelScheduledMatchReminders = vi.fn();
const requireUserId = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: (...args: unknown[]) => requireUserId(...args),
}));
vi.mock("@/server/account/delete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/account/delete")>()),
  deleteAccount: (...args: unknown[]) => deleteAccount(...args),
}));
vi.mock("@/server/account/notify", () => ({
  notifyAccountDeletion: (...args: unknown[]) => notifyAccountDeletion(...args),
}));
vi.mock("@/server/push/runtime", () => ({ apnsSender: () => apnsSender() }));
vi.mock("@/server/qstash/client", () => ({ qstashClientFromEnv: () => qstashClientFromEnv() }));
vi.mock("@/server/qstash/service", () => ({
  cancelScheduledMatchReminders: (...args: unknown[]) => cancelScheduledMatchReminders(...args),
}));

const { DELETE } = await import("./route");

function request() {
  return new Request("https://ball.example/api/me", { method: "DELETE" });
}

function requestWith(body: unknown) {
  return new Request("https://ball.example/api/me", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("the account deletion ordering guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    deleteAccount.mockResolvedValue({ transferred: [], cancelled: [] });
    notifyAccountDeletion.mockResolvedValue({ sent: 0, failed: 0 });
    apnsSender.mockReturnValue(() => Promise.resolve([]));
    qstashClientFromEnv.mockReturnValue({ cancel: vi.fn() });
    cancelScheduledMatchReminders.mockResolvedValue(undefined);
  });

  it("deletes and notifies on an ordinary request", async () => {
    const response = await DELETE(request());

    expect(response.status).toBe(200);
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(deleteAccount).toHaveBeenCalledWith(expect.anything(), {
      userId: "10000000-0000-4000-8000-000000000001",
      organizerFixtures: [],
    });
    expect(notifyAccountDeletion).toHaveBeenCalledTimes(1);
  });

  it("passes explicit organiser fixture choices to the deletion transaction", async () => {
    const choice = {
      matchId: "20000000-0000-4000-8000-000000000001",
      action: "cancel",
    };

    const response = await DELETE(requestWith({ organizerFixtures: [choice] }));

    expect(response.status).toBe(200);
    expect(deleteAccount).toHaveBeenCalledWith(expect.anything(), {
      userId: "10000000-0000-4000-8000-000000000001",
      organizerFixtures: [choice],
    });
  });

  /**
   * **The blocker, stated as the test.** A misconfigured `APNS_ENVIRONMENT` must fail *before*
   * anything irreversible happens. The 500 is then honest and the retry succeeds — where
   * previously the account was already gone and the retry would find nothing to delete.
   */
  it("deletes nothing when the APNs configuration is invalid", async () => {
    apnsSender.mockImplementation(() => {
      throw new Error("APNS_ENVIRONMENT must be \"sandbox\" or \"production\"");
    });

    const response = await DELETE(request());

    expect(response.status).toBe(500);
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(notifyAccountDeletion).not.toHaveBeenCalled();
  });

  /**
   * The other half of the same promise: once the deletion has committed, nothing downstream may
   * turn it into a failure. `notifyAccountDeletion` swallows its own errors, and this asserts
   * the route does not reintroduce what that function is careful to prevent.
   */
  it("still reports success when notification fails after the commit", async () => {
    notifyAccountDeletion.mockRejectedValue(new Error("APNs unreachable"));

    const response = await DELETE(request());

    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it("cancels reminders for every match the deletion called off", async () => {
    deleteAccount.mockResolvedValue({
      transferred: [],
      cancelled: [{
        matchId: "20000000-0000-4000-8000-000000000002",
        slug: "def",
        venueName: "Field",
        reason: "nobody eligible",
        notifyUserIds: [],
      }],
    });

    const response = await DELETE(request());

    expect(response.status).toBe(200);
    expect(cancelScheduledMatchReminders).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      "20000000-0000-4000-8000-000000000002",
    );
  });

  it("still reports success when reminder cleanup fails after deletion commits", async () => {
    deleteAccount.mockResolvedValue({
      transferred: [],
      cancelled: [{
        matchId: "20000000-0000-4000-8000-000000000002",
        slug: "def",
        venueName: "Field",
        reason: "nobody eligible",
        notifyUserIds: [],
      }],
    });
    cancelScheduledMatchReminders.mockRejectedValue(new Error("database unavailable"));

    const response = await DELETE(request());

    expect(response.status).toBe(200);
  });

  it("deletes nothing when reminder configuration is invalid", async () => {
    qstashClientFromEnv.mockImplementation(() => {
      throw new Error("QSTASH_TOKEN is required in production");
    });

    const response = await DELETE(request());

    expect(response.status).toBe(500);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  /**
   * **The privacy narrowing, asserted rather than assumed.** The service's outcome carries
   * `newHostId` and `notifyUserIds` — the latter being the user ids of everybody confirmed on a
   * cancelled match — and the contract schema declares neither. That Zod strips undeclared keys
   * is the mechanism, and a mechanism nothing checks is how the last two rounds' findings
   * survived. So this hands the route the wide shape and reads the wire.
   */
  it("does not return the internal ids the contract does not declare", async () => {
    deleteAccount.mockResolvedValue({
      transferred: [{
        matchId: "20000000-0000-4000-8000-000000000001",
        slug: "abc", venueName: "Field",
        newHostId: "30000000-0000-4000-8000-000000000009",
        newHostName: "Heir",
      }],
      cancelled: [{
        matchId: "20000000-0000-4000-8000-000000000002",
        slug: "def", venueName: "Field", reason: "nobody eligible",
        notifyUserIds: ["30000000-0000-4000-8000-000000000007"],
      }],
    });

    const body = await (await DELETE(request())).text();

    expect(body).not.toContain("notifyUserIds");
    expect(body).not.toContain("newHostId");
    expect(body).not.toContain("30000000-0000-4000-8000-000000000007");
    // Still says what it did, which is the reason the outcome is returned at all.
    expect(body).toContain("Heir");
  });

  /** A deploy without APNs credentials deletes accounts exactly as one with them does. */
  it("deletes when APNs is not configured at all", async () => {
    apnsSender.mockReturnValue(null);

    const response = await DELETE(request());

    expect(response.status).toBe(200);
    expect(deleteAccount).toHaveBeenCalledTimes(1);
  });
});
