import { beforeEach, describe, expect, it, vi } from "vitest";

const optionalUser = vi.fn();
const submit = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/env", () => ({ env: { authSecret: "route-test-secret" } }));
vi.mock("@/server/feedback/service", () => ({
  submitFeedback: (...args: unknown[]) => submit(...args),
}));
vi.mock("@/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/server/http")>("@/server/http");
  return { ...actual, optionalUserId: (...args: unknown[]) => optionalUser(...args) };
});

import { POST } from "./route";

describe("POST /api/feedback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    optionalUser.mockResolvedValue(null);
    submit.mockResolvedValue({
      id: "30000000-0000-4000-8000-000000000001",
      createdAt: "2026-09-23T12:00:00.000Z",
    });
  });

  it("accepts anonymous feedback and derives a private pacing key from the request", async () => {
    const response = await POST(new Request("https://ball.example/api/feedback", {
      method: "POST",
      headers: { "x-forwarded-for": "192.0.2.4" },
      body: JSON.stringify({ text: "A useful note", appVersion: "1.0.0 (19)", platform: "ios", authorId: "forged" }),
    }));
    expect(response.status).toBe(200);
    expect(submit).toHaveBeenCalledWith(expect.anything(), {
      authorId: null,
      input: { text: "A useful note", appVersion: "1.0.0 (19)", platform: "ios" },
      rateLimitKey: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(JSON.stringify(submit.mock.calls[0])).not.toContain("192.0.2.4");
  });

  it("retains the active signed-in author", async () => {
    const authorId = "10000000-0000-4000-8000-000000000001";
    optionalUser.mockResolvedValue(authorId);
    const response = await POST(new Request("https://ball.example/api/feedback", {
      method: "POST",
      body: JSON.stringify({ text: "A bug report", appVersion: "1.0.0 (19)", platform: "android" }),
    }));
    expect(response.status).toBe(200);
    expect(submit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ authorId }));
  });

  it("rejects malformed feedback before the service", async () => {
    const response = await POST(new Request("https://ball.example/api/feedback", {
      method: "POST",
      body: JSON.stringify({ text: "", appVersion: "1", platform: "ios" }),
    }));
    expect(response.status).toBe(422);
    expect(submit).not.toHaveBeenCalled();
  });
});
