import { afterEach, describe, expect, it, vi } from "vitest";

const PRIVATE_KEY = [
  "-----BEGIN PRIVATE KEY-----",
  "test-key-material",
  "-----END PRIVATE KEY-----",
  "",
].join("\n");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("APNs environment", () => {
  it("decodes a base64 PEM only when all three fields are present", async () => {
    vi.stubEnv("APNS_PRIVATE_KEY_BASE64", Buffer.from(PRIVATE_KEY).toString("base64"));
    vi.stubEnv("APNS_KEY_ID", "KEY123");
    vi.stubEnv("APNS_TEAM_ID", "D26WGBJ7D3");
    const { env } = await import("./env");

    expect(env.apns).toEqual({
      privateKey: PRIVATE_KEY,
      keyId: "KEY123",
      teamId: "D26WGBJ7D3",
    });
  });

  it("treats partial APNs configuration as absent in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APNS_KEY_ID", "KEY123");
    const { env } = await import("./env");

    expect(env.apns).toBeUndefined();
  });

  it("rejects malformed key encoding before it reaches APNs", async () => {
    vi.stubEnv("APNS_PRIVATE_KEY_BASE64", Buffer.from("not a PEM").toString("base64"));
    vi.stubEnv("APNS_KEY_ID", "KEY123");
    vi.stubEnv("APNS_TEAM_ID", "D26WGBJ7D3");
    const { env } = await import("./env");

    expect(() => env.apns).toThrowError(/base64-encoded contents/);
  });

  it("requires complete APNs configuration in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    vi.stubEnv("APPLE_CLIENT_ID", "apple-id");
    vi.stubEnv("APPLE_CLIENT_SECRET", "apple-secret");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/APNS_PRIVATE_KEY_BASE64/);
  });
});
