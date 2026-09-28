import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), get: vi.fn() }));
vi.mock("@/server/http", async original => ({
  ...await original<typeof import("@/server/http")>(), requireUserId: mocks.auth,
}));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: mocks.get }) }));

import { GET } from "./route";

const userId = "10000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";
const detail = createFixtureState().matches[0];
if (!detail) throw new Error("Missing match fixture");

describe("match detail installed-client result boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue(userId);
    mocks.get.mockResolvedValue(detail);
  });

  it("keeps an unmarked installed client on legacy-safe result capabilities", async () => {
    const response = await GET(new Request(`https://local.test/api/matches/${matchId}`), {
      params: Promise.resolve({ id: matchId }),
    });
    expect(response.status).toBe(200);
    expect(mocks.get).toHaveBeenCalledWith(matchId, userId, undefined, false, false);
  });

  it("enables the explicit two-sided contract for a marked client", async () => {
    const response = await GET(new Request(`https://local.test/api/matches/${matchId}`, {
      headers: { "X-Client-Build": "20" },
    }), { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    expect(mocks.get).toHaveBeenCalledWith(matchId, userId, undefined, true, false);
  });

  it("shows social platforms only to a bundle declaring the capability", async () => {
    await GET(new Request(`https://local.test/api/matches/${matchId}`, {
      headers: { "X-Client-Build": "20", "X-Client-Capabilities": "social-platform" },
    }), { params: Promise.resolve({ id: matchId }) });
    expect(mocks.get).toHaveBeenCalledWith(matchId, userId, undefined, true, true);
  });
});
