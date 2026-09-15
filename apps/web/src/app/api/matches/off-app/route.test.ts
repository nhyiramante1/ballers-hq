import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";
import { createMatchInput, matchDetailSchema } from "@campus-ball/shared";
import { ApiError } from "@/server/errors";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), create: vi.fn() }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ create: mocks.create }) }));
import { POST } from "./route";

const detail = createFixtureState().matches[0]!;
const input = { venueId: detail.venue.id, kickoffAt: detail.kickoffAt, minPlayers: 4, opponentName: "  Northside FC  " };
const request = (body: unknown) => new Request("https://local.test/api/matches/off-app", { method: "POST", body: JSON.stringify(body) });

describe("off-app match creation route", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue(detail.hostId); mocks.create.mockResolvedValue({ ...detail, opponentName: "Northside FC" }); });

  it("authenticates and passes the normalized input to the existing transactional creator", async () => {
    const response = await POST(request(input));
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(createMatchInput.parse(input), detail.hostId);
    expect(await response.json()).toEqual(matchDetailSchema.parse({ ...detail, opponentName: "Northside FC" }));
  });

  it.each([undefined, null, "", "x", "x".repeat(61)])("requires a valid label, not a silently stripped request: %s", async opponentName => {
    const response = await POST(request({ ...input, opponentName }));
    expect(response.status).toBe(422);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("refuses an unauthenticated request before creating", async () => {
    mocks.auth.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));
    expect((await POST(request(input))).status).toBe(401);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
