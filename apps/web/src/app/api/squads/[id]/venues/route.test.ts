import { beforeEach, describe, expect, it, vi } from "vitest";

const createSquadVenue = vi.fn();
const listSquadVenues = vi.fn();
const requireUserId = vi.fn();
const db = {};

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: (...args: unknown[]) => requireUserId(...args),
}));
vi.mock("@/server/venue/service", () => ({
  createSquadVenue: (...args: unknown[]) => createSquadVenue(...args),
  listSquadVenues: (...args: unknown[]) => listSquadVenues(...args),
}));

const { POST, GET } = await import("./route");
const squadId = "60000000-0000-4000-8000-000000000001";
const userId = "10000000-0000-4000-8000-000000000001";
const body = { name: "North Ground", lat: 42.9, lng: -85.6, source: "pin" };
const venue = {
  id: "70000000-0000-4000-8000-000000000001", ...body, area: "North Ballers",
  checkinRadiusM: 200, squadId, addedByName: "North Ballers", notes: null, pitchCount: null,
};

describe("POST /api/squads/:id/venues", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUserId.mockResolvedValue(userId);
    createSquadVenue.mockResolvedValue(venue);
  });

  it("returns 201 and passes the authenticated actor plus validated input", async () => {
    const response = await POST(new Request(`https://ball.example/api/squads/${squadId}/venues`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }), { params: Promise.resolve({ id: squadId }) });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ id: venue.id, squadId });
    expect(createSquadVenue).toHaveBeenCalledWith(db, {
      squadId, userId, input: expect.objectContaining(body),
    });
  });
});

it('GET returns only the member-scoped management projection', async () => {
  requireUserId.mockResolvedValue(userId);
  listSquadVenues.mockResolvedValue([{ ...venue, addedByDisplayName: 'Member', canRemove: true }]);
  const response = await GET(new Request(`https://ball.example/api/squads/${squadId}/venues`), { params: Promise.resolve({ id: squadId }) });
  expect(response.status).toBe(200);
  expect(listSquadVenues).toHaveBeenCalledWith(db, squadId, userId);
  await expect(response.json()).resolves.toMatchObject([{ addedByDisplayName: 'Member', canRemove: true }]);
});
