import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";
import { matchDetailSchema } from "@campus-ball/shared";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), report: vi.fn(), get: vi.fn(), sequence: [] as string[] }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth }));
vi.mock("@/server/match/result", () => ({ reportMatchResult: mocks.report }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { POST } from "./route";

const actorId = "10000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";
const detail = createFixtureState().matches[0]!;

describe("result report route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sequence.length = 0;
    mocks.auth.mockResolvedValue(actorId);
    mocks.report.mockImplementation(async () => { mocks.sequence.push("write"); });
    mocks.get.mockImplementation(async () => { mocks.sequence.push("read"); return detail; });
  });

  it("authenticates, validates, awaits the report, then reloads the projection", async () => {
    const input = { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 1 };
    const response = await POST(new Request("https://local.test/api/result", {
      method: "POST", body: JSON.stringify(input),
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    expect(mocks.report).toHaveBeenCalledWith({ kind: "db" }, { matchId, actorId, input });
    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, undefined, false);
    expect(mocks.sequence).toEqual(["write", "read"]);
    expect(await response.json()).toEqual(matchDetailSchema.parse(detail));
  });

  it("returns the current projection to the web client after reporting", async () => {
    const input = { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 1 };
    await POST(new Request("https://local.test/api/result", {
      method: "POST",
      body: JSON.stringify(input),
      headers: { "X-Client-Platform": "web" },
    }), { params: Promise.resolve({ id: matchId }) });

    expect(mocks.get).toHaveBeenCalledWith(matchId, actorId, undefined, true);
  });

  it("rejects malformed or contradictory request shapes before a write", async () => {
    const response = await POST(new Request("https://local.test/api/result", {
      method: "POST", body: JSON.stringify({ kind: "score", expectedRevision: 0, homeScore: 3 }),
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(422);
    expect(mocks.report).not.toHaveBeenCalled();
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
