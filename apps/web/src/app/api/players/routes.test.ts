import { myProfileSchema, playerSummarySchema } from "@campus-ball/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const PLAYER_ID = "10000000-0000-4000-8000-000000000002";
const player = {
  id: PLAYER_ID,
  displayName: "Ada",
  nickname: null,
  avatarUrl: null,
  snapHandle: null,
  positions: [],
  jerseyNo: null,
  rating: 80,
  isProvisional: true,
  matchesPlayed: 0,
  badge: "new" as const,
  showRate: null,
  punctualityMinutes: null,
  // CV-110. No FOUNDING_MEMBER_CUTOFF is set in the test env, and unset means nobody qualifies —
  // so false here is the rule's real answer, not a fixture convenience.
  isFoundingMember: false,
  // CV-111. Null until a founding member completes a check-in and the reveal stamps it.
  ogBadgeRevealedAt: null,
};
const mine = {
  ...player,
  id: USER_ID,
  matchNotificationsEnabled: true,
  visibility: "public" as const,
  onboardingVersion: 0,
};

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn<() => Promise<string>>(),
  parseId: vi.fn<(value: string) => string>(),
  get: vi.fn<(playerId: string, viewerId: string) => Promise<typeof player>>(),
  getMine: vi.fn<(playerId: string) => Promise<typeof mine>>(),
  list: vi.fn<(squadId?: string, viewerId?: string, query?: string) => Promise<(typeof player)[]>>(),
}));

vi.mock("@/server/http", () => ({
  apiResponse: async (work: () => Promise<unknown>) => Response.json(await work()),
  requireUserId: mocks.requireUserId,
  parseId: mocks.parseId,
}));
vi.mock("@/server/player/service", () => ({
  createPlayerService: () => ({ get: mocks.get, getMine: mocks.getMine, list: mocks.list }),
}));

import { GET as getMe } from "../me/route";
import { GET as getPlayer } from "./[id]/route";
import { GET as listPlayers } from "./route";

describe("player routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(USER_ID);
    mocks.parseId.mockImplementation((value) => value);
    mocks.get.mockResolvedValue(player);
    mocks.getMine.mockResolvedValue(mine);
    mocks.list.mockResolvedValue([player]);
  });

  it("loads the signed-in player's own profile", async () => {
    const response = await getMe(new Request("https://ball.example/api/me"));

    expect(mocks.getMine).toHaveBeenCalledWith(USER_ID, false, false);
    /**
     * **The expectation is parsed by the same schema the route parses with.**
     *
     * This compared the response to a raw literal, and the route returns
     * `myProfileSchema.parse(...)` — so **every additive profile field with a parse-time default
     * broke it**, which is the one evolution this contract is built to allow. Three separate
     * branches arrived at the merge gate red on this single assertion, for three different fields,
     * before anyone noticed the test was the thing at fault.
     *
     * Parsing the fixture keeps the assertion **exact** — a route inventing a field it was not
     * given still fails — while additive growth is tracked rather than fought.
     */
    await expect(response.json()).resolves.toEqual(myProfileSchema.parse(mine));
  });

  it("lists registered profiles only after authentication", async () => {
    const request = new Request("https://ball.example/api/players");
    const response = await listPlayers(request);

    expect(mocks.requireUserId).toHaveBeenCalledWith(request);
    expect(mocks.list).toHaveBeenCalledWith(undefined, USER_ID, undefined, false);
    await expect(response.json()).resolves.toEqual([playerSummarySchema.parse(player)]);
  });

  it("validates and scopes a requested squad roster to the signed-in viewer", async () => {
    const request = new Request(`https://ball.example/api/players?squadId=${PLAYER_ID}`);
    await listPlayers(request);

    expect(mocks.parseId).toHaveBeenCalledWith(PLAYER_ID);
    expect(mocks.list).toHaveBeenCalledWith(PLAYER_ID, USER_ID, undefined, false);
  });

  it("passes a trimmed player search to the service", async () => {
    const request = new Request("https://ball.example/api/players?q=%20Ada%20");
    await listPlayers(request);

    expect(mocks.list).toHaveBeenCalledWith(undefined, USER_ID, "Ada", false);
  });

  it("does not turn a one-character search into a global player listing", async () => {
    const response = await listPlayers(new Request("https://ball.example/api/players?q=A"));

    expect(mocks.list).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual([]);
  });

  it("validates a player id before loading its detail", async () => {
    const request = new Request(`https://ball.example/api/players/${PLAYER_ID}`);
    const response = await getPlayer(request, { params: Promise.resolve({ id: PLAYER_ID }) });

    expect(mocks.requireUserId).toHaveBeenCalledWith(request);
    expect(mocks.parseId).toHaveBeenCalledWith(PLAYER_ID);
    expect(mocks.get).toHaveBeenCalledWith(PLAYER_ID, USER_ID, false);
    await expect(response.json()).resolves.toEqual(playerSummarySchema.parse(player));
  });

  it("enables social-platform identity only for a bundle declaring it, not by build number", async () => {
    await listPlayers(new Request("https://ball.example/api/players", {
      headers: { "X-Client-Build": "19" },
    }));
    expect(mocks.list).toHaveBeenLastCalledWith(undefined, USER_ID, undefined, false);

    await listPlayers(new Request("https://ball.example/api/players", {
      headers: { "X-Client-Build": "20" },
    }));
    expect(mocks.list).toHaveBeenLastCalledWith(undefined, USER_ID, undefined, false);

    await listPlayers(new Request("https://ball.example/api/players", {
      headers: { "X-Client-Build": "20", "X-Client-Capabilities": "social-platform" },
    }));
    expect(mocks.list).toHaveBeenLastCalledWith(undefined, USER_ID, undefined, true);
  });
});
