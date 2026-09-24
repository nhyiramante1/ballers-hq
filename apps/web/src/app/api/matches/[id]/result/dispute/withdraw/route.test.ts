import { describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), withdraw: vi.fn(), get: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth }));
vi.mock("@/server/match/result", () => ({ withdrawMatchResultDispute: mocks.withdraw }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { POST } from "./route";

const actorId = "10000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";
const detail = createFixtureState().matches[0];
if (!detail) throw new Error("Missing match fixture");

describe("result dispute withdrawal route", () => {
  it("authenticates, validates, writes, and returns the refreshed projection", async () => {
    mocks.auth.mockResolvedValue(actorId);
    mocks.get.mockResolvedValue(detail);
    const input = { expectedRevision: 3 };
    const response = await POST(new Request("https://local.test/api/result/dispute/withdraw", {
      method: "POST", body: JSON.stringify(input),
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    expect(mocks.withdraw).toHaveBeenCalledWith({ kind: "db" }, { matchId, actorId, input });
    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, undefined, false);
  });
});
