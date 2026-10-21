import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), get: vi.fn(), execute: vi.fn() }));
vi.mock('@campus-ball/db', async original => ({ ...await original<typeof import('@campus-ball/db')>(),
  getDb: () => ({ execute: mocks.execute }) }));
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
    mocks.execute.mockResolvedValue([{ generation: '42:42:' }]);
  });

  it("keeps an unmarked installed client on legacy-safe result capabilities", async () => {
    const response = await GET(new Request(`https://local.test/api/matches/${matchId}`), {
      params: Promise.resolve({ id: matchId }),
    });
    expect(response.status).toBe(200);
    expect(mocks.get).toHaveBeenCalledWith(matchId, userId, undefined, false, false);
  });
  it('returns 304 without calling the detail service for an unchanged viewer and capability set', async () => {
    const url = `https://local.test/api/matches/${matchId}`;
    const first = await GET(new Request(url), { params: Promise.resolve({ id: matchId }) });
    expect(first.headers.get('ETag')).toBeTruthy();
    mocks.get.mockClear(); mocks.execute.mockClear();
    const next = await GET(new Request(url, { headers: { 'If-None-Match': first.headers.get('ETag')! } }), { params: Promise.resolve({ id: matchId }) });
    expect(next.status).toBe(304); expect(await next.text()).toBe('');
    expect(mocks.get).not.toHaveBeenCalled(); expect(mocks.execute).toHaveBeenCalledTimes(1);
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
