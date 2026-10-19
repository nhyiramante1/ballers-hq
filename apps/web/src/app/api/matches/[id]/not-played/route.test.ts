import { beforeEach, describe, expect, it, vi } from "vitest";
const seams = vi.hoisted(() => ({ auth: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", async importOriginal => ({ ...await importOriginal<object>(), requireUserId: seams.auth }));
vi.mock("@/server/match/not-played", () => ({ setMatchNotPlayed: seams.set }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: seams.get }) }));
import { POST } from "./route";
import { ApiError } from "@/server/errors";

const id = "10000000-0000-4000-8000-000000000001";
describe("not played authenticated route", () => {
  beforeEach(() => { vi.clearAllMocks(); seams.auth.mockResolvedValue("actor"); });
  const post = (body: unknown, matchId = id) => POST(new Request("https://ball.example/api/matches/not-played", {
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
  }), { params: Promise.resolve({ id: matchId }) });
  it("rejects unsigned requests before touching match state", async () => {
    seams.auth.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));
    expect((await post({})).status).toBe(401);
    expect(seams.set).not.toHaveBeenCalled();
  });
  it("validates UUID and undo type before dispatching", async () => {
    expect((await post({}, "bad")).status).toBe(422);
    expect((await post({ undo: "yes" })).status).toBe(422);
    expect(seams.set).not.toHaveBeenCalled();
  });
  it("uses authenticated identity and forwards server refusals", async () => {
    seams.set.mockRejectedValue(new ApiError("forbidden", "Only controllers"));
    expect((await post({ undo: true, actorId: "forged" })).status).toBe(403);
    expect(seams.set).toHaveBeenCalledWith({}, { matchId: id, actorId: "actor", undo: true });
  });
});
