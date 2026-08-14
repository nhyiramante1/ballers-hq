import { afterEach, describe, expect, it, vi } from "vitest";

const PRIVATE_KEY = [
  "-----BEGIN PRIVATE KEY-----",
  "test-key-material",
  "-----END PRIVATE KEY-----",
  "",
].join("\n");

function appleClientSecret(expiresAt: Date): string {
  const issuedAtSeconds = Math.floor(expiresAt.getTime() / 1000) - 60;
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: "APPLEKEY1" }))
    .toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: "D26WGBJ7D3",
    iat: issuedAtSeconds,
    exp: Math.floor(expiresAt.getTime() / 1000),
    aud: "https://appleid.apple.com",
    sub: "com.nhyiramante.realballers.web",
  })).toString("base64url");
  const signature = Buffer.alloc(64, 1).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

function stubAppleAndApns(clientSecret: string): void {
  vi.stubEnv("APPLE_CLIENT_ID", "com.nhyiramante.realballers.web");
  vi.stubEnv("APPLE_CLIENT_SECRET", clientSecret);
  vi.stubEnv("APNS_PRIVATE_KEY_BASE64", Buffer.from(PRIVATE_KEY).toString("base64"));
  vi.stubEnv("APNS_KEY_ID", "APNSKEY1");
  vi.stubEnv("APNS_TEAM_ID", "D26WGBJ7D3");
}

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

  it("allows the first production web deploy before Apple can verify its domain", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).not.toThrow();
  });

  it("still refuses an App Store release without Apple configuration", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/APPLE_CLIENT_ID\/APPLE_CLIENT_SECRET/);
  });

  it("rejects a placeholder Apple secret even when every field is present", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    stubAppleAndApns("placeholder");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/ES256 JWT, not a placeholder/);
  });

  it("still requires APNs configuration for an App Store release", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    vi.stubEnv("APPLE_CLIENT_ID", "com.nhyiramante.realballers.web");
    vi.stubEnv("APPLE_CLIENT_SECRET", appleClientSecret(new Date(Date.now() + 60_000)));
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/APNS_PRIVATE_KEY_BASE64/);
  });

  it("accepts a non-expired Apple JWT and APNs key for an App Store release", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    stubAppleAndApns(appleClientSecret(new Date(Date.now() + 60_000)));
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).not.toThrow();
  });

  it("rejects an expired Apple client secret before submission", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    stubAppleAndApns(appleClientSecret(new Date(Date.now() - 60_000)));
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/has expired/);
  });
});
