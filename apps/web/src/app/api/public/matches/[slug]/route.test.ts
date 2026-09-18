import { beforeEach, describe, expect, it, vi } from "vitest";
import { publicMatchSchema } from "@campus-ball/shared/contract";

const VIEWER_ID = "10000000-0000-4000-8000-000000000001";
const mocks = vi.hoisted(() => ({
  optionalUserId: vi.fn(),
  getPublicMatch: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", () => ({
  apiResponse: async (work: () => Promise<unknown>) => Response.json(await work()),
  optionalUserId: mocks.optionalUserId,
}));
vi.mock("@/server/match/guest", () => ({ getPublicMatch: mocks.getPublicMatch }));

import { GET } from "./route";

const match = {
  slug: "shared-match",
  status: "filling",
  venueName: "Field",
  venueArea: "Campus",
  kickoffAt: "2026-08-25T20:00:00.000Z",
  timezone: "America/Detroit",
  minPlayers: 2,
  counts: { confirmed: 1, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
  players: [],
  roles: [],
};

describe("GET /api/public/matches/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.optionalUserId.mockResolvedValue(VIEWER_ID);
    mocks.getPublicMatch.mockResolvedValue({ ...match, internalOnly: "must be stripped" });
  });

  it("passes an optional active viewer through to the visibility projection", async () => {
    const request = new Request("https://ball.example/api/public/matches/shared-match");
    const response = await GET(request, { params: Promise.resolve({ slug: "shared-match" }) });

    expect(mocks.optionalUserId).toHaveBeenCalledWith(request);
    expect(mocks.getPublicMatch).toHaveBeenCalledWith({}, "shared-match", VIEWER_ID);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(publicMatchSchema.parse(match));
  });
});
