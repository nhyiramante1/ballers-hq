import { describe, expect, it } from "vitest";

import { feedbackReceiptSchema, routes, submitFeedbackInput } from "./contract";

describe("feedback contract", () => {
  it("accepts bounded mobile and web feedback without client-owned identity", () => {
    expect(submitFeedbackInput.parse({
      text: "  The RSVP screen needs clearer copy.  ",
      appVersion: "1.0.0 (19)",
      platform: "ios",
      authorId: "10000000-0000-4000-8000-000000000001",
      rateLimitKey: "forged",
    })).toEqual({
      text: "The RSVP screen needs clearer copy.",
      appVersion: "1.0.0 (19)",
      platform: "ios",
    });
    expect(routes.feedback).toBe("/api/feedback");
  });

  it("rejects empty, oversized, and unknown-platform submissions", () => {
    expect(submitFeedbackInput.safeParse({ text: " ", appVersion: "1", platform: "web" }).success).toBe(false);
    expect(submitFeedbackInput.safeParse({ text: "x".repeat(2_001), appVersion: "1", platform: "web" }).success).toBe(false);
    expect(submitFeedbackInput.safeParse({ text: "Hello", appVersion: "1", platform: "desktop" }).success).toBe(false);
  });

  it("returns only the durable receipt", () => {
    expect(feedbackReceiptSchema.parse({
      id: "30000000-0000-4000-8000-000000000001",
      createdAt: "2026-09-23T12:00:00.000Z",
      rateLimitKey: "private",
    })).toEqual({
      id: "30000000-0000-4000-8000-000000000001",
      createdAt: "2026-09-23T12:00:00.000Z",
    });
  });
});
