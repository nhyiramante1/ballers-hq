import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The route CB-31 exists to add.
 *
 * **Nothing tested it, and that was a blocker.** Deleting the exported `PATCH` handler left
 * all twenty-four profile service and mock tests green — so the exact original defect, *no
 * `PATCH` route on `/api/me`*, could return without breaking a single assertion. The service
 * being well covered is what made this easy to miss: the tested part was never the missing
 * part.
 *
 * Mocked at the module boundary because what is asserted is the wiring — which subject the
 * handler writes as, that the body reaches validation, and what comes back — not the SQL,
 * which `update.database.test.ts` covers against a real Postgres.
 */
const update = vi.fn();
const getMine = vi.fn();
const requireUserId = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: (...args: unknown[]) => requireUserId(...args),
}));
vi.mock("@/server/player/service", () => ({
  createPlayerService: () => ({
    update: (...args: unknown[]) => update(...args),
    getMine: (...args: unknown[]) => getMine(...args),
  }),
}));

const { PATCH, GET } = await import("./route");

const SESSION_USER = "10000000-0000-4000-8000-000000000001";

const summary = {
  id: SESSION_USER,
  displayName: "Ama Serwaa",
  avatarUrl: null,
  snapHandle: "amaserwaa",
  positions: ["mid"],
  jerseyNo: 10,
  rating: 80,
  isProvisional: true,
  matchesPlayed: 0,
  badge: "new",
  showRate: null,
  punctualityMinutes: null,
  matchNotificationsEnabled: true,
  visibility: "public",
  onboardingVersion: 0,
};

function patch(body: unknown, marked = false) {
  return new Request("https://ball.example/api/me", {
    method: "PATCH",
    body: JSON.stringify(body),
    ...(marked ? { headers: { "X-Client-Build": "20" } } : {}),
  });
}

describe("PATCH /api/me", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUserId.mockResolvedValue(SESSION_USER);
    update.mockResolvedValue(summary);
    getMine.mockResolvedValue(summary);
  });

  it("exists, which is the whole point of CB-31", async () => {
    expect(typeof PATCH).toBe("function");
  });

  /**
   * **The subject is the session user and cannot be anything else.** There is no path
   * parameter, so a client naming somebody else in the body must not be able to edit them —
   * asserted rather than argued, because "the route cannot express it" is only true while
   * nobody adds an id to the schema.
   */
  it("writes as the session user, ignoring any id in the body", async () => {
    await PATCH(patch({ displayName: "Renamed", id: "20000000-0000-4000-8000-000000000002" }));

    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]?.[0]).toBe(SESSION_USER);
  });

  it("passes the parsed body through to the service", async () => {
    await PATCH(patch({ jerseyNo: 7 }));

    expect(update.mock.calls[0]?.[1]).toMatchObject({ jerseyNo: 7 });
  });

  it("lets only a marked client ask the service to change account mode", async () => {
    await PATCH(patch({ appMode: "organizing" }, true));
    expect(update.mock.calls[0]?.[2]).toBe(true);

    vi.clearAllMocks();
    requireUserId.mockResolvedValue(SESSION_USER);
    update.mockResolvedValue(summary);
    await PATCH(patch({ appMode: "playing" }));
    expect(update.mock.calls[0]?.[2]).toBe(false);
  });

  it.each([
    [undefined, false],
    ["19", false],
    ["19.5", false],
    ["20", true],
    ["21", true],
    ["20.5", false],
    ["not-a-build", false],
  ])("applies the numeric Build 20 boundary to app mode, never to social identity (%s)", async (build, supported) => {
    const request = new Request("https://ball.example/api/me", {
      method: "PATCH",
      body: JSON.stringify({ socialPlatform: "instagram" }),
      ...(build === undefined ? {} : { headers: { "X-Client-Build": build } }),
    });

    await PATCH(request);

    // Build 20 labels every handle "Snapchat"; the picker ships as a live update that keeps build 20.
    expect(update.mock.calls[0]?.[3]).toBe(false);
    expect(update.mock.calls[0]?.[2]).toBe(supported);
  });

  it.each([
    ["social-platform", true],
    ["lineup, social-platform", true],
    ["social-platforms", false],
    ["", false],
  ])("enables social identity only for a bundle declaring it (%j)", async (capabilities, supported) => {
    await PATCH(new Request("https://ball.example/api/me", {
      method: "PATCH",
      body: JSON.stringify({ socialPlatform: "instagram" }),
      headers: { "X-Client-Build": "20", "X-Client-Capabilities": capabilities },
    }));
    expect(update.mock.calls[0]?.[3]).toBe(supported);
  });
  it("accepts only the account-setup version this client contract understands", async () => {
    const completed = await PATCH(patch({ onboardingVersion: 1 }));
    expect(completed.status).toBe(200);
    expect(update.mock.calls[0]?.[1]).toMatchObject({ onboardingVersion: 1 });

    vi.clearAllMocks();
    requireUserId.mockResolvedValue(SESSION_USER);
    const future = await PATCH(patch({ onboardingVersion: 2 }));
    expect(future.status).toBe(422);
    expect(update).not.toHaveBeenCalled();
  });

  it("answers with the stored summary", async () => {
    const response = await PATCH(patch({ displayName: "Ama Serwaa" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: SESSION_USER, displayName: "Ama Serwaa" });
  });

  it("refuses a body the contract rejects, without reaching the service", async () => {
    // `positions` allows two; the owner's decision, and the schema is where it is enforced.
    const response = await PATCH(patch({ positions: ["gk", "def", "mid"] }));

    expect(response.status).toBe(422);
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses duplicate primary and secondary positions", async () => {
    const response = await PATCH(patch({ positions: ["gk", "gk"] }));

    expect(response.status).toBe(422);
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses an unauthenticated caller before touching the profile", async () => {
    const { ApiError } = await import("@/server/errors");
    requireUserId.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));

    const response = await PATCH(patch({ displayName: "Renamed" }));

    expect(response.status).toBe(401);
    expect(update).not.toHaveBeenCalled();
  });

  it("leaves GET reading rather than writing", async () => {
    await GET(new Request("https://ball.example/api/me"));

    expect(getMine).toHaveBeenCalledTimes(1);
    expect(getMine.mock.calls[0]?.[1]).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("exposes stored mode state only to a marked client", async () => {
    await GET(new Request("https://ball.example/api/me", {
      headers: { "X-Client-Build": "20" },
    }));
    expect(getMine.mock.calls[0]?.[1]).toBe(true);
    expect(getMine.mock.calls[0]?.[2]).toBe(false);

    await GET(new Request("https://ball.example/api/me", {
      headers: { "X-Client-Build": "20", "X-Client-Capabilities": "social-platform" },
    }));
    expect(getMine.mock.calls[1]?.[2]).toBe(true);
  });

  /** Owner, 2026-10-06: a fresh account on the web app at /app could not get past role choice. */
  it("lets the app's web build choose and change account mode", async () => {
    await PATCH(new Request("https://ball.example/api/me", {
      method: "PATCH",
      body: JSON.stringify({ appMode: "playing" }),
      headers: { "X-Client-Platform": "web", "X-Client-Capabilities": "social-platform" },
    }));
    expect(update.mock.calls[0]?.[2]).toBe(true);
    expect(update.mock.calls[0]?.[3]).toBe(true);

    await GET(new Request("https://ball.example/api/me", { headers: { "X-Client-Platform": "web" } }));
    expect(getMine.mock.calls.at(-1)?.[1]).toBe(true);
  });

  it("does not expose app-mode capability to the shipped Build 19 client", async () => {
    await GET(new Request("https://ball.example/api/me", {
      headers: { "X-Client-Build": "19" },
    }));
    expect(getMine.mock.calls[0]?.[1]).toBe(false);
  });

  it("accepts a future integer build for app-mode capability", async () => {
    await GET(new Request("https://ball.example/api/me", {
      headers: { "X-Client-Build": "21" },
    }));
    expect(getMine.mock.calls[0]?.[1]).toBe(true);
  });
});
