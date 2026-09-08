import { createFixtureState } from "@campus-ball/shared/mock";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateLineup: vi.fn(),
  get: vi.fn(),
  requireUserId: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/http")>(),
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/lineup/service", () => ({ generateLineup: mocks.generateLineup }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { POST } from "./route";

const storedDetail = createFixtureState().matches[0];
if (!storedDetail) throw new Error("Missing fixture");

describe("generate lineup route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    mocks.get.mockResolvedValue({ ...storedDetail, internalOnly: "must be stripped" });
  });

  it("authenticates, generates, then returns the stored detail", async () => {
    const matchId = "20000000-0000-4000-8000-000000000001";
    const response = await POST(new Request(`https://ball.example/api/matches/${matchId}/lineup/generate`, {
      method: "POST",
      body: JSON.stringify({ expectedRevision: 0 }),
      headers: { "content-type": "application/json" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(response.status).toBe(200);
    expect(mocks.generateLineup).toHaveBeenCalledWith({ kind: "db" }, {
      matchId,
      hostId: "10000000-0000-4000-8000-000000000001",
      input: { expectedRevision: 0 },
    });
    expect(mocks.get).toHaveBeenCalledWith(matchId, "10000000-0000-4000-8000-000000000001");
    const generateOrder = mocks.generateLineup.mock.invocationCallOrder[0];
    const readOrder = mocks.get.mock.invocationCallOrder[0];
    expect(generateOrder).toBeTypeOf("number");
    expect(readOrder).toBeTypeOf("number");
    expect(generateOrder as number).toBeLessThan(readOrder as number);
    await expect(response.json()).resolves.toEqual(storedDetail);
  });
});
