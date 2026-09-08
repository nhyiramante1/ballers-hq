import { createMockApi } from "@campus-ball/shared/mock";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkIn: vi.fn(),
  get: vi.fn(),
  parseId: vi.fn<(value: string) => string>(),
  parseJson: vi.fn<(request: Request) => Promise<unknown>>(),
  requireUserId: vi.fn<(request: Request) => Promise<string>>(),
}));

const db = {};
const userId = "10000000-0000-4000-8000-000000000001";

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", () => ({
  apiResponse: async <T>(work: () => Promise<T>) => Response.json(await work()),
  parseId: mocks.parseId,
  parseJson: mocks.parseJson,
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/match/check-in", () => ({ checkIn: mocks.checkIn }));
vi.mock("@/server/match/service", () => ({
  createMatchService: () => ({ get: mocks.get }),
}));

import { POST } from "./route";

describe("check-in route verification metadata", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.parseId.mockImplementation((value) => value);
    mocks.parseJson.mockImplementation((request) => request.json());
    mocks.requireUserId.mockResolvedValue(userId);
    const api = createMockApi();
    const detail = await api.listMatches().then(async ([match]) => {
      if (!match) throw new Error("Missing fixture match");
      return api.getMatch(match.id);
    });
    mocks.get.mockResolvedValue(detail);
  });

  it("tells the client when distance verification was skipped", async () => {
    mocks.checkIn.mockResolvedValue({
      attendance: "present",
      distanceM: 1_000_000,
      verificationSkipped: true,
    });
    const id = "20000000-0000-4000-8000-000000000001";
    const request = new Request(`https://ball.example/api/matches/${id}/checkin`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lat: 40.7128, lng: -74.006, accuracyM: 12 }),
    });

    const response = await POST(request, { params: Promise.resolve({ id }) });
    const body = await response.json() as { checkInVerificationSkipped?: boolean };

    expect(mocks.requireUserId).toHaveBeenCalledWith(request);
    expect(mocks.parseId).toHaveBeenCalledWith(id);
    expect(mocks.checkIn).toHaveBeenCalledWith(db, {
      matchId: id,
      userId,
      input: { lat: 40.7128, lng: -74.006, accuracyM: 12 },
    });
    expect(mocks.get).toHaveBeenCalledWith(id, userId);
    expect(body.checkInVerificationSkipped).toBe(true);
  });
});
