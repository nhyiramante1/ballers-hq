import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ verify: vi.fn(), prompt: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => "db" }));
vi.mock("@/server/qstash/webhook", () => ({ verifiedQStashBody: mocks.verify }));
vi.mock("@/server/push/rating-prompts", () => ({ notifyRatingPrompt: mocks.prompt }));
vi.mock("@/server/push/runtime", () => ({ bestEffortApnsSender: () => "sender" }));
import { POST } from "./route";

describe("signed rating follow-up callback", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.verify.mockResolvedValue('{"matchId":"match"}'); mocks.prompt.mockResolvedValue({ claimed: 2 }); });
  it("verifies before dispatching the follow-up", async () => {
    const response = await POST(new Request("https://ball.example/api/webhooks/qstash/rating-followup", { method: "POST" }));
    expect(response.status).toBe(200);
    expect(mocks.prompt).toHaveBeenCalledWith("db", "sender", "match", "rate_followup");
  });
  it.each(["{", "{}", '{"matchId":4}'])("does not dispatch malformed payload %s", async body => {
    mocks.verify.mockResolvedValue(body);
    const response = await POST(new Request("https://ball.example/api/webhooks/qstash/rating-followup", { method: "POST" }));
    expect(response.status).toBe(422);
    expect(mocks.prompt).not.toHaveBeenCalled();
  });
  it("does not dispatch unverified requests", async () => {
    mocks.verify.mockRejectedValue(new Error("signature refused"));
    const response = await POST(new Request("https://ball.example/api/webhooks/qstash/rating-followup", { method: "POST" }));
    expect(response.status).not.toBe(200);
    expect(mocks.prompt).not.toHaveBeenCalled();
  });
});
