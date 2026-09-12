import { createFixtureState } from "@campus-ball/shared/mock";
import { matchDetailSchema } from "@campus-ball/shared/contract";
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
const sequence: string[] = [];

describe("generate lineup route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sequence.length = 0;
    mocks.requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    mocks.generateLineup.mockImplementation(async () => {
      sequence.push("generate:start");
      await Promise.resolve();
      sequence.push("generate:settled");
    });
    mocks.get.mockImplementation(async () => {
      sequence.push("read");
      return { ...storedDetail, internalOnly: "must be stripped" };
    });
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
    expect(sequence).toEqual(["generate:start", "generate:settled", "read"]);
    await expect(response.json()).resolves.toEqual(matchDetailSchema.parse(storedDetail));
  });
});
