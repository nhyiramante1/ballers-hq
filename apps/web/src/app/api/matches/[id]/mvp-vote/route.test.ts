import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  parseId: vi.fn<(value: string) => string>(),
  submitMvpVote: vi.fn(),
  clearMvpVote: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  return { ...actual, requireUserId: mocks.requireUserId, parseId: mocks.parseId };
});
vi.mock("@/server/mvp/service", () => ({
  submitMvpVote: mocks.submitMvpVote,
  clearMvpVote: mocks.clearMvpVote,
}));

import { DELETE, PUT } from "./route";

const matchId = "20000000-0000-4000-8000-000000000002";
const voterId = "10000000-0000-4000-8000-000000000001";
const candidatePlayerId = "30000000-0000-4000-8000-000000000003";

describe("MVP vote route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(voterId);
    mocks.parseId.mockImplementation((value) => value);
    mocks.submitMvpVote.mockResolvedValue({ matchId, candidatePlayerId });
    mocks.clearMvpVote.mockResolvedValue({ cleared: true });
  });

  it("upserts one parsed candidate for the authenticated voter", async () => {
    const response = await PUT(new Request("https://ball.example/mvp", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ candidatePlayerId }),
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ matchId, candidatePlayerId });
    expect(mocks.submitMvpVote).toHaveBeenCalledWith({ kind: "db" }, {
      matchId, voterId, candidatePlayerId,
    });
  });

  it("clears only the authenticated viewer's ballot", async () => {
    const response = await DELETE(new Request("https://ball.example/mvp", { method: "DELETE" }), {
      params: Promise.resolve({ id: matchId }),
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ cleared: true });
    expect(mocks.clearMvpVote).toHaveBeenCalledWith({ kind: "db" }, { matchId, voterId });
  });
});
