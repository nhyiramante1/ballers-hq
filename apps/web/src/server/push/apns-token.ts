import { createSign } from "node:crypto";

/**
 * The APNs provider authentication token — an ES256 JWT Apple accepts in place of a
 * certificate.
 *
 * **This is direct APNs, not Expo's push service.** The distinction is not cosmetic and it
 * was worth settling before any of this was written: the owner has `APNS_KEY_ID`,
 * `APNS_TEAM_ID` and `APNS_PRIVATE_KEY_BASE64` configured, which is APNs signing material,
 * and §4's older wording ("Expo send service") could have been read the other way. It
 * decides what `push_tokens.token` must contain — see `sendPush`.
 *
 * Apple's rules that shape this module, both of which are failure modes rather than style:
 *
 * - A token older than **one hour** is rejected with `ExpiredProviderToken`.
 * - Minting a *new* token more than once every **20 minutes** is rejected with
 *   `TooManyProviderTokenUpdates`. So this cannot simply sign one per request; a busy
 *   moment would lock us out of sending at exactly the wrong time.
 *
 * Hence a cache with a refresh window comfortably inside both bounds. The clock is injected
 * so the expiry is testable without waiting an hour.
 */

export type ApnsCredentials = {
  /** PEM contents of the .p8 key. */
  privateKey: string;
  keyId: string;
  teamId: string;
};

/**
 * Refreshed at 45 minutes: old enough to stay far outside Apple's 20-minute floor even if
 * several requests race, young enough that a token is never close to the 60-minute ceiling
 * when it goes out.
 */
export const TOKEN_REFRESH_MS = 45 * 60 * 1000;

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Signs one token. Exported for tests; callers should use `createApnsTokenProvider` so the
 * 20-minute rule is respected.
 *
 * `dsaEncoding: "ieee-p1363"` is the detail that makes this work. Node's default for ECDSA
 * is DER, and JOSE requires the raw `r || s` pair — a DER signature is a well-formed
 * signature that Apple rejects, which would present as an authentication failure with
 * nothing visibly wrong in the key or the claims.
 */
export function signApnsToken(credentials: ApnsCredentials, issuedAt: Date): string {
  const header = base64Url(JSON.stringify({ alg: "ES256", kid: credentials.keyId }));
  const payload = base64Url(JSON.stringify({
    iss: credentials.teamId,
    iat: Math.floor(issuedAt.getTime() / 1000),
  }));
  const signature = createSign("SHA256")
    .update(`${header}.${payload}`)
    .sign({ key: credentials.privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${base64Url(signature)}`;
}

export type ApnsTokenProvider = (now?: Date) => string;

/**
 * A provider that mints on first use and then reuses until the refresh window passes.
 *
 * Kept as a closure rather than a module-level variable so tests can hold two independent
 * ones, and so a credential change produces a new provider rather than silently reusing a
 * token signed with the old key.
 */
export function createApnsTokenProvider(credentials: ApnsCredentials): ApnsTokenProvider {
  let cached: { token: string; issuedAt: number } | null = null;

  return (now = new Date()) => {
    if (cached && now.getTime() - cached.issuedAt < TOKEN_REFRESH_MS) {
      return cached.token;
    }
    const token = signApnsToken(credentials, now);
    cached = { token, issuedAt: now.getTime() };
    return token;
  };
}
