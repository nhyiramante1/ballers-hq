import { beforeEach, describe, expect, it, vi } from "vitest";

const block = vi.fn();
const requireUser = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/moderation/service", () => ({
  blockUser: (...args: unknown[]) => block(...args),
  unblockUser: vi.fn(),
}));
vi.mock("@/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/server/http")>("@/server/http");
  return { ...actual, requireUserId: (...args: unknown[]) => requireUser(...args) };
});

import { PUT } from "./route";

describe("PUT /api/blocks/[userId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUser.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    block.mockResolvedValue({
      blockedUserId: "20000000-0000-4000-8000-000000000001",
      displayName: "Blocked player",
      createdAt: "2026-08-22T20:00:00.000Z",
    });
  });

  it("always takes blocker authority from the session", async () => {
    const response = await PUT(new Request("https://ball.example/api/blocks/target", {
      method: "PUT",
      body: JSON.stringify({ blockerId: "90000000-0000-4000-8000-000000000001" }),
    }), { params: Promise.resolve({ userId: "20000000-0000-4000-8000-000000000001" }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      blockedUserId: "20000000-0000-4000-8000-000000000001",
      displayName: "Blocked player",
    });
    expect(block).toHaveBeenCalledWith(expect.anything(), {
      blockerId: "10000000-0000-4000-8000-000000000001",
      blockedUserId: "20000000-0000-4000-8000-000000000001",
    });
  });
});
