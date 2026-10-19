import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState, createMockApi } from "@campus-ball/shared/mock";
const seams = vi.hoisted(() => ({ auth: vi.fn(), undo: vi.fn(), get: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", async original => ({ ...await original<object>(), requireUserId: seams.auth }));
vi.mock("@/server/match/full-time", () => ({ undoFullTime: seams.undo }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: seams.get }) }));
vi.mock("@/server/qstash/client", () => ({ qstashClientFromEnv: () => null }));
import { POST } from "./route";
import { ApiError } from "@/server/errors";
const id = "10000000-0000-4000-8000-000000000001";
describe("authenticated Full time undo route", () => {
  beforeEach(async () => {
    vi.resetAllMocks(); seams.auth.mockResolvedValue("actor");
    const api = createMockApi(createFixtureState()); const [match] = await api.listMatches();
    seams.get.mockResolvedValue(await api.getMatch(match!.id));
  });
  const post = (matchId = id) => POST(new Request("https://ball.example/full-time/undo", { method: "POST" }),
    { params: Promise.resolve({ id: matchId }) });
  it("refuses unsigned requests before touching match state", async () => {
    seams.auth.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));
    expect((await post()).status).toBe(401); expect(seams.undo).not.toHaveBeenCalled();
  });
  it("validates the match id and uses authenticated actor identity", async () => {
    expect((await post("bad")).status).toBe(422); expect(seams.undo).not.toHaveBeenCalled();
    expect((await post()).status).toBe(200);
    expect(seams.undo).toHaveBeenCalledWith({}, null, { matchId: id, actorId: "actor" });
  });
  it("preserves the server's expired-window refusal", async () => {
    seams.undo.mockRejectedValue(new ApiError("rsvp_closed", "Undo window closed"));
    expect((await post()).status).toBe(409);
  });
});
