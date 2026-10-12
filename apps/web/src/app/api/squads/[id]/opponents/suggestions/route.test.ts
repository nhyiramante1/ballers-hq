import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  match: vi.fn(),
  suggest: vi.fn(),
}));
vi.mock("@/server/http", async original => ({
  ...await original<typeof import("@/server/http")>(),
  requireUserId: mocks.auth,
}));
vi.mock("@/server/match/service", () => ({
  createMatchService: () => ({
    matchOffAppOpponentSuggestions: mocks.match,
    suggestSquadOpponents: mocks.suggest,
  }),
}));

import { GET } from "./route";

const homeSquadId = "10000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ id: homeSquadId }) };

function request(query = "") {
  return new Request(`https://local.test/api/squads/${homeSquadId}/opponents/suggestions${query}`);
}

describe("opponent suggestions route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue(userId);
    mocks.suggest.mockResolvedValue([]);
    mocks.match.mockResolvedValue([]);
  });

  it("keeps the existing ranked-suggestions path when no typed name is supplied", async () => {
    const response = await GET(request(), context);

    expect(response.status).toBe(200);
    expect(mocks.suggest).toHaveBeenCalledWith(homeSquadId, userId);
    expect(mocks.match).not.toHaveBeenCalled();
  });

  it("trims and routes a typed off-app name through the authenticated match path", async () => {
    const response = await GET(request("?name=%20Unathletico%20Madrid%20"), context);

    expect(response.status).toBe(200);
    expect(mocks.match).toHaveBeenCalledWith(homeSquadId, "Unathletico Madrid", userId);
    expect(mocks.suggest).not.toHaveBeenCalled();
  });

  it.each(["?name=", `?name=${"x".repeat(61)}`])("rejects an invalid typed name: %s", async query => {
    const response = await GET(request(query), context);

    expect(response.status).toBe(422);
    expect(mocks.match).not.toHaveBeenCalled();
    expect(mocks.suggest).not.toHaveBeenCalled();
  });

  it("refuses an unauthenticated lookup before either service path", async () => {
    mocks.auth.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));

    expect((await GET(request("?name=Northside"), context)).status).toBe(401);
    expect(mocks.match).not.toHaveBeenCalled();
    expect(mocks.suggest).not.toHaveBeenCalled();
  });
});
