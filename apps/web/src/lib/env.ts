/**
 * Server-side environment. Fails loudly at first use rather than producing a confusing
 * downstream error — a missing OAuth secret should say so, not surface as a redirect loop.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example.`,
    );
  }
  return value;
}

function optional(name: string): string | undefined {
  return process.env[name] || undefined;
}

/**
 * A social provider is configured only if both halves are present. Half-configured is
 * treated as absent — an OAuth provider with an id and no secret fails at the callback,
 * which is a miserable thing to debug.
 */
function provider(
  idVar: string,
  secretVar: string,
): { clientId: string; clientSecret: string } | undefined {
  const clientId = optional(idVar);
  const clientSecret = optional(secretVar);
  if (!clientId || !clientSecret) return undefined;
  return { clientId, clientSecret };
}

function privateKeyFromBase64(encoded: string): string {
  const privateKey = Buffer.from(encoded, "base64").toString("utf8");
  if (!privateKey.includes("-----BEGIN PRIVATE KEY-----") ||
      !privateKey.includes("-----END PRIVATE KEY-----")) {
    throw new Error(
      "APNS_PRIVATE_KEY_BASE64 must be the base64-encoded contents of the APNs .p8 file. " +
        "See .env.example.",
    );
  }
  return privateKey;
}

export const isProduction = process.env["NODE_ENV"] === "production";

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get authSecret() {
    return required("BETTER_AUTH_SECRET");
  },
  get authUrl() {
    return required("BETTER_AUTH_URL");
  },
  get google() {
    return provider("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  },
  get github() {
    return provider("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET");
  },
  /**
   * Apple needs a paid Apple Developer account, so it stays optional in development —
   * requiring it would mean nobody can run sign-in locally until the $99/yr enrolment
   * clears. It is asserted in production instead, because shipping to the App Store
   * without Sign in with Apple alongside Google/GitHub gets the build rejected.
   */
  get apple() {
    const base = provider("APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET");
    if (!base) return undefined;
    const appBundleIdentifier = optional("APPLE_APP_BUNDLE_IDENTIFIER");
    return appBundleIdentifier ? { ...base, appBundleIdentifier } : base;
  },
  /**
   * APNs signing material is base64-encoded so a multi-line PEM survives environment
   * variable parsers unchanged. Like OAuth providers, a partial configuration is absent
   * in development and rejected by the production startup assertion below.
   */
  get apns() {
    const privateKeyBase64 = optional("APNS_PRIVATE_KEY_BASE64");
    const keyId = optional("APNS_KEY_ID");
    const teamId = optional("APNS_TEAM_ID");
    if (!privateKeyBase64 || !keyId || !teamId) return undefined;
    return { privateKey: privateKeyFromBase64(privateKeyBase64), keyId, teamId };
  },
} as const;

/**
 * Call once at startup. Catches a misconfigured deploy at boot rather than when the
 * first player taps "sign in with Apple" and gets a blank page.
 */
export function assertAuthProvidersConfigured(): void {
  if (!env.google && !env.github && !env.apple) {
    throw new Error(
      "No social sign-in provider is configured. Set at least one of the " +
        "GOOGLE_*, GITHUB_* or APPLE_* variable pairs. See .env.example.",
    );
  }
  if (isProduction && !env.apple) {
    throw new Error(
      "APPLE_CLIENT_ID/APPLE_CLIENT_SECRET are required in production: the App " +
        "Store rejects apps offering third-party sign-in without Sign in with Apple.",
    );
  }
  if (isProduction && !env.apns) {
    throw new Error(
      "APNS_PRIVATE_KEY_BASE64/APNS_KEY_ID/APNS_TEAM_ID are required in production. " +
        "See .env.example.",
    );
  }
}
