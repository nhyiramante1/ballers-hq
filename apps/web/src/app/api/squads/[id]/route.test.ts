import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  renameSquad: vi.fn(),
  archiveSquad: vi.fn(),
}));
const db = {};

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/squad/maintenance", () => ({
  renameSquad: mocks.renameSquad,
  archiveSquad: mocks.archiveSquad,
}));

const { DELETE, PATCH } = await import("./route");
const squadId = "60000000-0000-4000-8000-000000000001";
const ownerId = "10000000-0000-4000-8000-000000000001";
const squad = {
  id: squadId,
  name: "Monday Night Football",
  handle: "monday-5v5s",
  memberCount: 8,
  isArchived: false,
  isOwner: true,
  viewerRole: "owner" as const,
  timezone: "America/Detroit",
  visibility: "public" as const,
};
const context = { params: Promise.resolve({ id: squadId }) };

describe("squad resource route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(ownerId);
    mocks.renameSquad.mockResolvedValue(squad);
    mocks.archiveSquad.mockResolvedValue({ ...squad, isArchived: true });
  });

  it("passes an authenticated, validated rename to the service", async () => {
    const request = new Request(`https://ball.example/api/squads/${squadId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Monday Night Football" }),
    });

    const response = await PATCH(request, context);

    expect(response.status).toBe(200);
    expect(mocks.renameSquad).toHaveBeenCalledWith(db, {
      squadId,
      ownerId,
      input: { name: "Monday Night Football" },
    });
  });

  it("rejects an invalid rename before the service", async () => {
    const request = new Request(`https://ball.example/api/squads/${squadId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "x" }),
    });

    const response = await PATCH(request, context);

    expect(response.status).toBe(422);
    expect(mocks.renameSquad).not.toHaveBeenCalled();
  });

  it("addresses archive by session owner and path id", async () => {
    const request = new Request(`https://ball.example/api/squads/${squadId}`, {
      method: "DELETE",
    });

    const response = await DELETE(request, context);

    expect(response.status).toBe(200);
    expect(mocks.archiveSquad).toHaveBeenCalledWith(db, { squadId, ownerId });
  });
});
