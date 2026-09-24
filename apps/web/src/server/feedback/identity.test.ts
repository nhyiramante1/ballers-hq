import { describe, expect, it } from "vitest";

import { feedbackRateLimitKey } from "./identity";

describe("feedback pacing identity", () => {
  const secret = "test-secret-with-enough-entropy";

  it("binds signed-in submissions to the account rather than a changing address", () => {
    const authorId = "10000000-0000-4000-8000-000000000001";
    const first = feedbackRateLimitKey(new Request("https://ball.example", {
      headers: { "x-forwarded-for": "192.0.2.1" },
    }), authorId, secret);
    const second = feedbackRateLimitKey(new Request("https://ball.example", {
      headers: { "x-forwarded-for": "198.51.100.2" },
    }), authorId, secret);
    expect(first).toBe(second);
    expect(first).not.toContain(authorId);
  });

  it("uses only the proxy's left-most address and never emits the raw address", () => {
    const first = feedbackRateLimitKey(new Request("https://ball.example", {
      headers: { "x-forwarded-for": "192.0.2.1, 10.0.0.1" },
    }), null, secret);
    const second = feedbackRateLimitKey(new Request("https://ball.example", {
      headers: { "x-forwarded-for": "192.0.2.1, 10.0.0.2" },
    }), null, secret);
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toContain("192.0.2.1");
  });
});
