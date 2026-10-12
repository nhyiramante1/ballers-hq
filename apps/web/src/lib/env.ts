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
 * **Case and surrounding whitespace are normalised — production incident 2026-08-25.**
 *
 * `CHECKIN_GEOFENCE_BYPASS` was set to `TRUE` in Vercel. That matched neither `"true"` nor
 * `"false"`, so this threw — and because it is read inside the check-in request rather than at
 * boot, the throw surfaced as `internal_error` on that one endpoint and nowhere else. Every
 * check-in in production had failed with "Something went wrong on the match server", which in
 * turn meant no `ogBadgeRevealedAt` was ever stamped and no founding badge could appear.
 *
 * **Normalising is not the same as being permissive**, which is the stance the callers rely on.
 * `TRUE` and ` true ` state the same unambiguous intent as `true`; what stays refused is a value
 * that genuinely does not say which it is — `yes`, `1`, `on` — and, above all, *absence*, which
 * still means `false` rather than being guessed at.
 */
function explicitBoolean(name: string): boolean {
  const value = optional(name)?.trim().toLowerCase();
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error(`${name} must be either \"true\" or \"false\". See .env.example.`);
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

const APPLE_MAX_CLIENT_SECRET_SECONDS = 15_777_000;

function jwtObject(segment: string, label: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // The targeted error below is more useful than leaking JSON/base64 implementation detail.
  }
  throw new Error(`APPLE_CLIENT_SECRET has an invalid JWT ${label}. See .env.example.`);
}

/**
 * Catches placeholders, expired credentials and the common wrong-ID/key mistakes. The
 * signature itself is verified by Apple; without the public key this startup guard can
 * validate its ES256 shape but must not pretend to authenticate it locally.
 */
export function assertAppleClientSecretUsable(
  clientId: string,
  clientSecret: string,
  now = new Date(),
): void {
  const segments = clientSecret.split(".");
  if (segments.length !== 3) {
    throw new Error("APPLE_CLIENT_SECRET must be an ES256 JWT, not a placeholder. See .env.example.");
  }
  const [headerSegment, payloadSegment, signatureSegment] = segments;
  if (!headerSegment || !payloadSegment || !signatureSegment) {
    throw new Error("APPLE_CLIENT_SECRET must be a complete ES256 JWT. See .env.example.");
  }
  const header = jwtObject(headerSegment, "header");
  const payload = jwtObject(payloadSegment, "payload");
  if (header["alg"] !== "ES256" || typeof header["kid"] !== "string" || !header["kid"]) {
    throw new Error("APPLE_CLIENT_SECRET must use ES256 and include the Apple Key ID.");
  }
  if (Buffer.from(signatureSegment, "base64url").length !== 64) {
    throw new Error("APPLE_CLIENT_SECRET does not contain an ES256 signature.");
  }
  const issuedAt = payload["iat"];
  const expiresAt = payload["exp"];
  if (payload["aud"] !== "https://appleid.apple.com" || payload["sub"] !== clientId ||
      typeof payload["iss"] !== "string" || !payload["iss"] ||
      typeof issuedAt !== "number" || typeof expiresAt !== "number") {
    throw new Error("APPLE_CLIENT_SECRET claims do not match the configured Apple Services ID.");
  }
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (expiresAt <= nowSeconds) {
    throw new Error("APPLE_CLIENT_SECRET has expired. Generate a replacement; see .env.example.");
  }
  if (expiresAt <= issuedAt || expiresAt - issuedAt > APPLE_MAX_CLIENT_SECRET_SECONDS) {
    throw new Error("APPLE_CLIENT_SECRET expiry exceeds Apple's six-month maximum.");
  }
}

export const env = {
  /**
   * Temporary CB-39 testing switch. Unset and explicit false both enforce the geofence;
   * invalid values fail loudly rather than accidentally making production permissive.
   */
  get checkInGeofenceBypass() {
    return explicitBoolean("CHECKIN_GEOFENCE_BYPASS");
  },
  /**
   * The bootstrap squad's stable id — CV-109. Overrides the handle-based lookup in
   * `legacySquadId()` when set, `undefined` when not.
   *
   * **Why an id and not the handle itself.** The handle is derived from
   * `LEGACY_SQUAD_NAME`, a display string that has already been wrong once in production —
   * `Mandem Fc` holds the handle `calvin-ballers` today because that squad *is* the
   * pre-squads backfill target and its handle cannot move without breaking every future
   * lookup. An id sidesteps the coupling entirely rather than trading one derived string
   * for another.
   *
   * Optional and falls back to the handle lookup when unset, because every existing
   * environment — local, preview, and production until this is set there — has no such
   * variable. The fallback is not a courtesy; it is what keeps every database that predates
   * this change working unchanged.
   */
  get bootstrapSquadId() {
    const raw = optional("BOOTSTRAP_SQUAD_ID");
    if (raw === undefined) return undefined;
    /**
     * **Shape-checked here so a typo fails where it can be explained — added on merge, CV-109.**
     *
     * The branch's own tests cover a *valid* uuid naming no row, which fails cleanly. A
     * *malformed* one is the likelier mistake when a human sets a new variable by hand, and it
     * would otherwise reach Postgres as `invalid input syntax for type uuid` — still a 500, but
     * a driver error rather than the diagnosable failure `legacySquadId`'s docblock promises.
     * Refusing it here keeps that promise true.
     */
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.trim())) {
      throw new Error(`BOOTSTRAP_SQUAD_ID is not a valid uuid: ${raw}`);
    }
    return raw.trim();
  },
  get appStoreRelease() {
    return explicitBoolean("APP_STORE_RELEASE");
  },
  /**
   * The founding-member cutoff — CV-110. Anyone whose profile was created strictly before this
   * instant carries the badge.
   *
   * **A server value on purpose.** The owner asked for a date they could move later; putting it
   * here makes "later" a Vercel change and a redeploy, where a shared constant or an
   * `EXPO_PUBLIC_*` variable would be baked into the binary and cost an App Store release.
   *
   * Unset means **nobody** is a founding member rather than everybody — the same direction the
   * contract's `.default(false)` takes, because a badge that arrives late is merely late while
   * one that arrives on the wrong people is a claim about them. An unparseable value throws
   * rather than silently degrading, matching `explicitBoolean`'s stance on a permissive default.
   */
  get foundingMemberCutoff(): Date | null {
    const raw = process.env["FOUNDING_MEMBER_CUTOFF"];
    if (raw === undefined || raw.trim() === "") return null;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`FOUNDING_MEMBER_CUTOFF is not a valid date: ${raw}`);
    }
    return parsed;
  },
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
    const credentials = provider("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
    if (!credentials) return undefined;
    /**
     * Signing out ends the Ballers session, not the browser's Google session. Without an
     * explicit prompt Google may immediately reuse the last account, which makes a successful
     * sign-out look broken and prevents switching accounts. This option is consumed by both
     * web and Expo OAuth because they share the same Better Auth server configuration.
     */
    return { ...credentials, prompt: "select_account" as const };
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
  if (env.appStoreRelease && !env.apple) {
    throw new Error(
      "APPLE_CLIENT_ID/APPLE_CLIENT_SECRET are required for an App Store release: the App " +
        "Store rejects apps offering third-party sign-in without Sign in with Apple.",
    );
  }
  if (env.appStoreRelease && env.apple) {
    assertAppleClientSecretUsable(env.apple.clientId, env.apple.clientSecret);
  }
  if (env.appStoreRelease && !env.apns) {
    throw new Error(
      "APNS_PRIVATE_KEY_BASE64/APNS_KEY_ID/APNS_TEAM_ID are required for an App Store release. " +
        "See .env.example.",
    );
  }
}
