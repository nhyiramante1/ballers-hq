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

    await expect(POST(request)).rejects.toThrow("QSTASH_CURRENT_SIGNING_KEY is required");
  });
});
