import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("QStash reminder route", () => {
  it("does not disguise missing signing keys as an invalid caller signature", async () => {
    vi.stubEnv("QSTASH_CURRENT_SIGNING_KEY", "");
    vi.stubEnv("QSTASH_NEXT_SIGNING_KEY", "");
    const request = new Request("https://ball.example/api/webhooks/qstash/reminder", {
      method: "POST",
      headers: { "upstash-signature": "present-but-not-verified" },
      body: JSON.stringify({
        matchId: "10000000-0000-4000-8000-000000000001",
        kind: "reconfirm_2h",
      }),
    });

    // The rule this test has always enforced: our own missing configuration must never
    // be reported as the caller's bad signature. It used to enforce that by asserting
    // the route threw — which stopped being the behaviour once `apiResponse` began
    // answering unexpected failures instead of rethrowing them into Next's 500 page.
    // The blame boundary is what matters and it is unchanged: 500 and ours, not 401
    // and theirs.
    const response = await POST(request);
    const body = await response.json() as { error: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe("internal_error");
    expect(body.error).not.toBe("unauthorized");
    expect(body.error).not.toBe("forbidden");
  });
});
