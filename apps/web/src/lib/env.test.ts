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

  it("rejects a DER-encoded signature, which is what Node produces by default", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "true");
    // The whole point of the length check, and it was previously unguarded: every fixture
    // signed a valid 64-byte P1363 signature, so deleting the check broke no test. A DER
    // signature is longer and variable, which is exactly what `sign()` returns without
    // `dsaEncoding: "ieee-p1363"` — the mistake the generator exists to avoid.
    const der = appleClientSecret(new Date(Date.now() + 60_000))
      .replace(/\.[^.]+$/, `.${Buffer.alloc(70, 1).toString("base64url")}`);
    stubAppleAndApns(der);
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/does not contain an ES256 signature/);
  });
});

describe("Google OAuth configuration", () => {
  it("forces the account chooser into the authorization round trip", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const [{ env }, { google }] = await Promise.all([
      import("./env"),
      import("better-auth/social-providers"),
    ]);
    const config = env.google;
    expect(config).toEqual({
      clientId: "google-id",
      clientSecret: "google-secret",
      prompt: "select_account",
    });
    if (!config) throw new Error("Google fixture was not configured");

    const url = await google(config).createAuthorizationURL({
      state: "signed-out-round-trip",
      codeVerifier: "chooser-test-verifier",
      redirectURI: "https://ball.nhyiramante.com/api/auth/callback/google",
    });

    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("prompt")).toBe("select_account");
  });
});

describe("APP_STORE_RELEASE", () => {
  it("leaves the Apple requirements off when explicitly false", async () => {
    // `.env.example` ships `APP_STORE_RELEASE="false"`, so this literal is the value the
    // owner actually pastes into a deployment — and it was the one path no test covered.
    // This is the case that has to keep working for the domain-verification deploy Apple
    // requires before it will issue the credentials the guard asks for.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_STORE_RELEASE", "false");
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).not.toThrow();
  });

  it("refuses a value that is neither true nor false rather than guessing", async () => {
    // A flag that gates an App Store rule must not be satisfiable by "yes", "1" or "TRUE".
    // Silent truthiness here would mean someone believing the guard was on while it was
    // off, which is worse than the guard not existing.
    vi.stubEnv("APP_STORE_RELEASE", "yes");
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-secret");
    const { assertAuthProvidersConfigured } = await import("./env");

    expect(() => assertAuthProvidersConfigured()).toThrowError(/must be either/);
  });
});

describe("CHECKIN_GEOFENCE_BYPASS", () => {
  it("defaults to enforcing the geofence when unset", async () => {
    const { env } = await import("./env");
    expect(env.checkInGeofenceBypass).toBe(false);
  });

  it("enables only for the exact true value", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "true");
    const { env } = await import("./env");
    expect(env.checkInGeofenceBypass).toBe(true);
  });

  it("rejects ambiguous permissive values", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "1");
    const { env } = await import("./env");
    expect(() => env.checkInGeofenceBypass).toThrowError(/must be either/);
  });
});

describe("FOUNDING_MEMBER_CUTOFF", () => {
  it("treats an unset or blank cutoff as disabled", async () => {
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "   ");
    const { env } = await import("./env");

    expect(env.foundingMemberCutoff).toBeNull();
  });

  it("parses a configured instant", async () => {
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "2026-09-01T00:00:00.000Z");
    const { env } = await import("./env");

    expect(env.foundingMemberCutoff?.toISOString()).toBe("2026-09-01T00:00:00.000Z");
  });

  it("throws on an unparseable cutoff instead of silently disabling every badge", async () => {
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "after orientation week");
    const { env } = await import("./env");

    expect(() => env.foundingMemberCutoff).toThrowError(/not a valid date/);
  });
});

/**
 * The 2026-08-25 production incident. `CHECKIN_GEOFENCE_BYPASS=TRUE` threw inside the check-in
 * request, so every check-in returned `internal_error` and no founding badge could ever be
 * stamped. Casing and stray whitespace must not be able to take an endpoint down.
 */
describe("explicitBoolean normalisation", () => {
  it("accepts a value whose casing or padding differs", async () => {
    for (const raw of ["TRUE", "True", " true ", "	true"]) {
      vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", raw);
      const { env } = await import("./env");
      expect(env.checkInGeofenceBypass, raw).toBe(true);
    }
    for (const raw of ["FALSE", "False", " false "]) {
      vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", raw);
      const { env } = await import("./env");
      expect(env.checkInGeofenceBypass, raw).toBe(false);
    }
  });

  it("still refuses a value that does not say which it is", async () => {
    for (const raw of ["yes", "1", "on"]) {
      vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", raw);
      const { env } = await import("./env");
      expect(() => env.checkInGeofenceBypass, raw).toThrowError(/must be either/);
    }
  });

  it("still treats absence as false rather than guessing", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "");
    const { env } = await import("./env");
    expect(env.checkInGeofenceBypass).toBe(false);
  });
});
