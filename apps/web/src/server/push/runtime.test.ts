import { afterEach, describe, expect, it, vi } from "vitest";

import { apnsSender, bestEffortApnsSender } from "./runtime";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("best-effort APNs sender resolution", () => {
  it("turns notification configuration failure into no sender", () => {
    const privateKey = [
      "-----BEGIN PRIVATE KEY-----",
      "test-key",
      "-----END PRIVATE KEY-----",
    ].join("\n");
    vi.stubEnv("APNS_PRIVATE_KEY_BASE64", Buffer.from(privateKey).toString("base64"));
    vi.stubEnv("APNS_KEY_ID", "test-key-id");
    vi.stubEnv("APNS_TEAM_ID", "test-team-id");
    vi.stubEnv("APNS_ENVIRONMENT", "");

    expect(() => apnsSender()).toThrow(/APNS_ENVIRONMENT/);
    expect(bestEffortApnsSender()).toBeNull();
  });
});
