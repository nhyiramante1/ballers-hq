import { pingSquadMemberInput } from "@campus-ball/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ping: vi.fn(),
  parseId: vi.fn<(value: string) => string>(),
  parseJson: vi.fn<(request: Request, schema: unknown) => Promise<unknown>>(),
  requireUserId: vi.fn<(request: Request) => Promise<string>>(),
}));

const db = {};
const sender = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", () => ({
  apiResponse: async <T>(work: () => Promise<T>) => Response.json(await work()),
  parseId: mocks.parseId,
  parseJson: mocks.parseJson,
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/match/reach", () => ({ pingSquadMember: mocks.ping }));
vi.mock("@/server/push/runtime", () => ({ bestEffortApnsSender: () => sender }));

import { POST } from "./route";

describe("ping-player route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.parseId.mockReturnValue("match-id");
    mocks.parseJson.mockResolvedValue({ squadId: "squad-id", userId: "target-id" });
    mocks.requireUserId.mockResolvedValue("actor-id");
    mocks.ping.mockResolvedValue({ nextAvailableAt: new Date("2026-10-12T18:00:00.000Z") });
  });

  it("binds the organiser to the session and the target to validated input", async () => {
    const request = new Request("https://ball.example/api/matches/raw/ping-player", {
      method: "POST", body: "{}",
    });
    const response = await POST(request, { params: Promise.resolve({ id: "raw" }) });

    expect(mocks.parseJson).toHaveBeenCalledWith(request, pingSquadMemberInput);
    expect(mocks.ping).toHaveBeenCalledWith(db, sender, {
      matchId: "match-id", userId: "actor-id", squadId: "squad-id", targetUserId: "target-id",
    });
    await expect(response.json()).resolves.toEqual({ nextAvailableAt: "2026-10-12T18:00:00.000Z" });
  });
});
