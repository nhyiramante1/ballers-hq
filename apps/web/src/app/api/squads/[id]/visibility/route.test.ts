import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  updateSquadVisibility: vi.fn(),
  notifySquadVisibilityChanged: vi.fn(),
  bestEffortApnsSender: vi.fn(),
}));
const db = {};
const sender = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/squad/maintenance", () => ({
  updateSquadVisibility: mocks.updateSquadVisibility,
}));
vi.mock("@/server/push/squad-events", () => ({
  notifySquadVisibilityChanged: mocks.notifySquadVisibilityChanged,
}));
vi.mock("@/server/push/runtime", () => ({
  bestEffortApnsSender: mocks.bestEffortApnsSender,
}));

const { PUT } = await import("./route");
const squadId = "60000000-0000-4000-8000-000000000001";
const actorId = "10000000-0000-4000-8000-000000000001";
const squad = {
  id: squadId,
  name: "Mandem FC",
  handle: "mandem-fc",
  memberCount: 8,
  isArchived: false,
  isOwner: false,
  viewerRole: "manager" as const,
  timezone: "America/Detroit",
  visibility: "private" as const,
};
const context = { params: Promise.resolve({ id: squadId }) };

describe("squad visibility route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(actorId);
    mocks.bestEffortApnsSender.mockReturnValue(sender);
    mocks.updateSquadVisibility.mockResolvedValue({
      squad,
      notification: {
        memberIds: ["10000000-0000-4000-8000-000000000002"],
        squadName: "Mandem FC",
        visibility: "private",
      },
    });
  });

  it("passes the authenticated actor and validated visibility to the service", async () => {
    const response = await PUT(new Request(`https://ball.example/api/squads/${squadId}/visibility`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visibility: "private" }),
    }), context);

    expect(response.status).toBe(200);
    expect(mocks.updateSquadVisibility).toHaveBeenCalledWith(db, {
      squadId,
      actorId,
      input: { visibility: "private" },
    });
    expect(mocks.notifySquadVisibilityChanged).toHaveBeenCalledWith(
      db,
      sender,
      expect.objectContaining({ visibility: "private" }),
    );
  });

  it("rejects an invalid value before the service", async () => {
    const response = await PUT(new Request(`https://ball.example/api/squads/${squadId}/visibility`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visibility: "friends" }),
    }), context);

    expect(response.status).toBe(422);
    expect(mocks.updateSquadVisibility).not.toHaveBeenCalled();
  });

  it("does not notify for an idempotent update", async () => {
    mocks.updateSquadVisibility.mockResolvedValue({ squad, notification: null });

    const response = await PUT(new Request(`https://ball.example/api/squads/${squadId}/visibility`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visibility: "private" }),
    }), context);

    expect(response.status).toBe(200);
    expect(mocks.notifySquadVisibilityChanged).not.toHaveBeenCalled();
  });
});
