import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), withdraw: vi.fn(), get: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth }));
vi.mock("@/server/match/result", () => ({ withdrawMatchResultDispute: mocks.withdraw }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { POST } from "./route";

const actorId = "10000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";
const actingSquadIds = [
  "30000000-0000-4000-8000-000000000001",
  "30000000-0000-4000-8000-000000000002",
] as const;
const detail = createFixtureState().matches[0];
if (!detail) throw new Error("Missing match fixture");

describe("result dispute withdrawal route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue(actorId);
    mocks.get.mockResolvedValue(detail);
  });

  it.each(actingSquadIds)("preserves selected side %s through the withdrawal response", async actingSquadId => {
    const input = { expectedRevision: 3, actingSquadId };
    const response = await POST(new Request("https://local.test/api/result/dispute/withdraw", {
      method: "POST", body: JSON.stringify(input), headers: { "X-Client-Platform": "web" },
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    expect(mocks.withdraw).toHaveBeenCalledWith({ kind: "db" }, { matchId, actorId, input });
    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, actingSquadId, true);
  });

  it("keeps Build 19 on the legacy projection", async () => {
    const input = { expectedRevision: 3, actingSquadId: actingSquadIds[0] };
    await POST(new Request("https://local.test/api/result/dispute/withdraw", {
      method: "POST", body: JSON.stringify(input), headers: { "X-Client-Build": "19" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, actingSquadIds[0], false);
  });
});
