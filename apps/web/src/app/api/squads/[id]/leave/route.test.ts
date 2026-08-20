import { beforeEach, describe, expect, it, vi } from "vitest";

const leaveSquad = vi.fn();
const requireUserId = vi.fn();
const qstashClientFromEnv = vi.fn();
const cancelScheduledMatchReminders = vi.fn();
const db = {};

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: (...args: unknown[]) => requireUserId(...args),
}));
vi.mock("@/server/squad/leave", () => ({
  leaveSquad: (...args: unknown[]) => leaveSquad(...args),
  cancelledMatchIds: (outcome: { cancelled: { matchId: string }[] }) =>
    outcome.cancelled.map((entry) => entry.matchId),
}));
vi.mock("@/server/qstash/client", () => ({ qstashClientFromEnv: () => qstashClientFromEnv() }));
vi.mock("@/server/qstash/service", () => ({
  cancelScheduledMatchReminders: (...args: unknown[]) => cancelScheduledMatchReminders(...args),
}));

const { POST } = await import("./route");

const squadId = "60000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";

function request() {
  return new Request(`https://ball.example/api/squads/${squadId}/leave`, { method: "POST" });
}

describe("squad leave reminder cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    qstashClientFromEnv.mockReturnValue({ cancel: vi.fn() });
    leaveSquad.mockResolvedValue({
      transferred: [],
      cancelled: [{ matchId, slug: "cancelled-ball", reason: "No eligible host remained" }],
    });
    cancelScheduledMatchReminders.mockResolvedValue(undefined);
  });

  it("cancels reminders for each match the departure called off", async () => {
    const response = await POST(request(), { params: Promise.resolve({ id: squadId }) });

    expect(response.status).toBe(200);
    expect(cancelScheduledMatchReminders).toHaveBeenCalledWith(
      db,
      expect.anything(),
      matchId,
    );
  });

  it("resolves reminder configuration before changing membership", async () => {
    qstashClientFromEnv.mockImplementation(() => {
      throw new Error("QSTASH_TOKEN is required in production");
    });

    const response = await POST(request(), { params: Promise.resolve({ id: squadId }) });

    expect(response.status).toBe(500);
    expect(leaveSquad).not.toHaveBeenCalled();
  });

  it("does not report a committed departure as failed when cleanup fails", async () => {
    cancelScheduledMatchReminders.mockRejectedValue(new Error("database unavailable"));

    const response = await POST(request(), { params: Promise.resolve({ id: squadId }) });

    expect(leaveSquad).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it("waits for every cleanup even when an earlier one fails", async () => {
    const secondMatchId = "20000000-0000-4000-8000-000000000002";
    leaveSquad.mockResolvedValue({
      transferred: [],
      cancelled: [
        { matchId, slug: "first", reason: "No eligible host remained" },
        { matchId: secondMatchId, slug: "second", reason: "No eligible host remained" },
      ],
    });
    let finishSecond: () => void = () => undefined;
    const secondCleanup = new Promise<void>((resolve) => {
      finishSecond = () => resolve();
    });
    cancelScheduledMatchReminders.mockImplementation(
      (_db: unknown, _client: unknown, currentMatchId: string) =>
        currentMatchId === matchId
          ? Promise.reject(new Error("first cleanup failed"))
          : secondCleanup,
    );
    let responded = false;
    const responsePromise = POST(request(), { params: Promise.resolve({ id: squadId }) })
      .then((response) => {
        responded = true;
        return response;
      });

    await vi.waitFor(() => expect(cancelScheduledMatchReminders).toHaveBeenCalledTimes(2));
    expect(responded).toBe(false);
    finishSecond();

    expect((await responsePromise).status).toBe(200);
  });
});
