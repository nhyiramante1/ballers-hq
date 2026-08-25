import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  parseId: vi.fn<(value: string) => string>(),
  submitRating: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  return {
    ...actual,
    requireUserId: mocks.requireUserId,
    parseId: mocks.parseId,
  };
});
vi.mock("@/server/rating/service", () => ({ submitRating: mocks.submitRating }));

import { POST } from "./route";

describe("rating route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    mocks.parseId.mockImplementation((value) => value);
    mocks.submitRating.mockResolvedValue({
      matchId: "20000000-0000-4000-8000-000000000002",
      playerId: "30000000-0000-4000-8000-000000000003",
      stars: 4.3,
    });
  });

  it("authenticates, parses both ids and the body, then returns the contract response", async () => {
    const request = new Request("https://ball.example/api/matches/m/players/p/rating", {
      method: "POST",
      body: JSON.stringify({ stars: 4.3 }),
      headers: { "content-type": "application/json" },
    });
    const response = await POST(request, {
      params: Promise.resolve({
        id: "20000000-0000-4000-8000-000000000002",
        playerId: "30000000-0000-4000-8000-000000000003",
      }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      matchId: "20000000-0000-4000-8000-000000000002",
      playerId: "30000000-0000-4000-8000-000000000003",
      stars: 4.3,
    });
    expect(mocks.parseId).toHaveBeenCalledTimes(2);
    expect(mocks.submitRating).toHaveBeenCalledWith({ kind: "db" }, {
      matchId: "20000000-0000-4000-8000-000000000002",
      playerId: "30000000-0000-4000-8000-000000000003",
      raterId: "10000000-0000-4000-8000-000000000001",
      input: { stars: 4.3 },
    });
  });

  /**
   * 4.35 is 8.7 on the ten-point scale and became admissible on 2026-08-25, so the refused value
   * moved to one that is still off the 0.05 grid. The point of the test is unchanged: the route
   * refuses a malformed rating before the service is reached.
   */
  it("rejects a body outside the star contract before the service", async () => {
    const response = await POST(new Request("https://ball.example/rating", {
      method: "POST",
      body: JSON.stringify({ stars: 4.33 }),
      headers: { "content-type": "application/json" },
    }), {
      params: Promise.resolve({
        id: "20000000-0000-4000-8000-000000000002",
        playerId: "30000000-0000-4000-8000-000000000003",
      }),
    });

    expect(response.status).toBe(422);
    expect(mocks.submitRating).not.toHaveBeenCalled();
  });
});
