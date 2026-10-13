import { ApiError } from "@/server/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  register: vi.fn(),
  remove: vi.fn(),
  config: vi.fn(),
  db: {},
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => mocks.db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/http")>(),
  requireUserId: mocks.auth,
}));
vi.mock("@/server/push/web-subscriptions", () => ({
  registerWebPushSubscription: mocks.register,
  deleteWebPushSubscription: mocks.remove,
  webPushPublicConfig: mocks.config,
}));

import { GET } from "./key/route";
import { DELETE, POST } from "./subscriptions/route";

const P256DH = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 9)]).toString("base64url");
const AUTH = Buffer.alloc(16, 3).toString("base64url");
const input = {
  endpoint: "https://fcm.googleapis.com/fcm/send/browser",
  keys: { p256dh: P256DH, auth: AUTH },
  expirationTime: null,
  vapidKeyId: "key-id",
};

describe("web push subscription routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue("user-session");
    mocks.config.mockReturnValue({ publicKey: "public-key", keyId: "key-id" });
    mocks.register.mockResolvedValue({
      vapidKeyId: "key-id", expirationTime: null, lastSeenAt: "2026-10-13T00:00:00.000Z",
    });
    mocks.remove.mockResolvedValue({ removed: true });
  });

  it("publishes only current public VAPID metadata without caching", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ publicKey: "public-key", keyId: "key-id" });
  });

  it("upserts a subscription for the session user and forwards only a coarseable user agent", async () => {
    const request = new Request("https://ball.example/api/push/web/subscriptions", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Browser UA" },
      body: JSON.stringify(input),
    });
    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mocks.register).toHaveBeenCalledWith(mocks.db, {
      userId: "user-session",
      input,
      userAgent: "Browser UA",
    });
    const body = await response.json() as Record<string, unknown>;
    expect(body).not.toHaveProperty("endpoint");
    expect(body).not.toHaveProperty("keys");
  });

  it("deletes only through the session-bound service call", async () => {
    const request = new Request("https://ball.example/api/push/web/subscriptions", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: input.endpoint }),
    });
    const response = await DELETE(request);

    expect(response.status).toBe(200);
    expect(mocks.remove).toHaveBeenCalledWith(mocks.db, {
      userId: "user-session",
      endpoint: input.endpoint,
    });
    await expect(response.json()).resolves.toEqual({ removed: true });
  });

  it.each([[POST, "POST", input], [DELETE, "DELETE", { endpoint: input.endpoint }]] as const)(
    "requires authentication before handling %s",
    async (handler, method, body) => {
      mocks.auth.mockRejectedValue(new ApiError("unauthorized", "Sign in required"));
      const response = await handler(new Request("https://ball.example/api/push/web/subscriptions", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }));
      expect(response.status).toBe(401);
      expect(mocks.register).not.toHaveBeenCalled();
      expect(mocks.remove).not.toHaveBeenCalled();
    },
  );
});
