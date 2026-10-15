import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ verify: vi.fn(), prompt: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => "db" }));
vi.mock("@/server/qstash/webhook", () => ({ verifiedQStashBody: mocks.verify }));
vi.mock("@/server/push/rating-prompts", () => ({ notifyRatingPrompt: mocks.prompt }));
vi.mock("@/server/push/runtime", () => ({ bestEffortApnsSender: () => "sender" }));
import { POST } from "./route";

describe("signed rating reminder callback", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.verify.mockResolvedValue('{"matchId":"match"}'); mocks.prompt.mockResolvedValue({ claimed: 2 }); });
  it("verifies before dispatching the reminder", async () => {
    const response = await POST(new Request("https://ball.example/api/webhooks/qstash/rating-reminder", { method: "POST" }));
    expect(response.status).toBe(200);
    expect(mocks.prompt).toHaveBeenCalledWith("db", "sender", "match", "rate_reminder");
  });
  it("does not dispatch unverified requests", async () => {
    mocks.verify.mockRejectedValue(new Error("signature refused"));
    const response = await POST(new Request("https://ball.example/api/webhooks/qstash/rating-reminder", { method: "POST" }));
    expect(response.status).not.toBe(200);
    expect(mocks.prompt).not.toHaveBeenCalled();
  });
});
