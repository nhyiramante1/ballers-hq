import { createFixtureState } from "@campus-ball/shared/mock";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  saveLineup: vi.fn(),
  get: vi.fn(),
  requireUserId: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/http")>(),
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/lineup/service", () => ({ saveLineup: mocks.saveLineup }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { PUT } from "./route";

const storedDetail = createFixtureState().matches[0];
if (!storedDetail) throw new Error("Missing fixture");

describe("save lineup route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    mocks.get.mockResolvedValue({ ...storedDetail, internalOnly: "must be stripped" });
  });

  it("passes the revision and complete assignment body to the service", async () => {
    const matchId = "20000000-0000-4000-8000-000000000001";
    const input = { expectedRevision: 2, assignments: [] };
    const response = await PUT(new Request(`https://ball.example/api/matches/${matchId}/lineup`, {
      method: "PUT",
      body: JSON.stringify(input),
      headers: { "content-type": "application/json" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(response.status).toBe(200);
    expect(mocks.saveLineup).toHaveBeenCalledWith({ kind: "db" }, {
      matchId,
      hostId: "10000000-0000-4000-8000-000000000001",
      input,
    });
    expect(mocks.get).toHaveBeenCalledWith(matchId, "10000000-0000-4000-8000-000000000001");
    const saveOrder = mocks.saveLineup.mock.invocationCallOrder[0];
    const readOrder = mocks.get.mock.invocationCallOrder[0];
    expect(saveOrder).toBeTypeOf("number");
    expect(readOrder).toBeTypeOf("number");
    expect(saveOrder as number).toBeLessThan(readOrder as number);
    await expect(response.json()).resolves.toEqual(storedDetail);
  });

  it("rejects duplicate player assignments before the service", async () => {
    const matchId = "20000000-0000-4000-8000-000000000001";
    const assignment = {
      playerId: "30000000-0000-4000-8000-000000000001",
      team: "a",
      slot: { position: "gk", ordinal: 1 },
    };
    const response = await PUT(new Request(`https://ball.example/api/matches/${matchId}/lineup`, {
      method: "PUT",
      body: JSON.stringify({ expectedRevision: 2, assignments: [assignment, assignment] }),
      headers: { "content-type": "application/json" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(response.status).toBe(422);
    expect(mocks.saveLineup).not.toHaveBeenCalled();
  });
});
