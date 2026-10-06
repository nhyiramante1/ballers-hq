import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";
import { matchDetailSchema } from "@campus-ball/shared";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), dispute: vi.fn(), get: vi.fn(), sequence: [] as string[] }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth }));
vi.mock("@/server/match/result", () => ({ disputeMatchResult: mocks.dispute }));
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

describe("result dispute route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sequence.length = 0;
    mocks.auth.mockResolvedValue(actorId);
    mocks.dispute.mockImplementation(async () => { mocks.sequence.push("write"); });
    mocks.get.mockImplementation(async () => { mocks.sequence.push("read"); return detail; });
  });

  it.each(actingSquadIds)("preserves selected side %s through the dispute response", async actingSquadId => {
    const input = { expectedRevision: 2, actingSquadId };
    const response = await POST(new Request("https://local.test/api/result/dispute", {
      method: "POST", body: JSON.stringify(input), headers: { "X-Client-Platform": "web" },
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    expect(mocks.dispute).toHaveBeenCalledWith({ kind: "db" }, { matchId, actorId, input });
    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, actingSquadId, true);
    expect(mocks.sequence).toEqual(["write", "read"]);
    expect(await response.json()).toEqual(matchDetailSchema.parse(detail));
  });

  it("keeps Build 19 on the legacy projection", async () => {
    const input = { expectedRevision: 2, actingSquadId: actingSquadIds[0] };
    await POST(new Request("https://local.test/api/result/dispute", {
      method: "POST", body: JSON.stringify(input), headers: { "X-Client-Build": "19" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, actingSquadIds[0], false);
  });

  it("rejects a malformed revision before writing", async () => {
    const response = await POST(new Request("https://local.test/api/result/dispute", {
      method: "POST", body: JSON.stringify({ expectedRevision: -1 }),
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(422);
    expect(mocks.dispute).not.toHaveBeenCalled();
  });
});
