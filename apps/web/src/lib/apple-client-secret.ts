import { sign } from "node:crypto";
import { BUNDLE_ID } from "@campus-ball/shared/config";

/**
 * Apple's client secret is a JWT you mint yourself, not a value they hand you.
 *
 * It lives in `src/` rather than beside the script that calls it for one reason: the web
 * project collects tests from `apps/web/src/**` only, deliberately, because
 * `apps/web/scripts/*.test.ts` writes to the owner's live database and must stay out of the
 * default suite. Logic left in a script is logic that cannot be tested — every other script
 * in that directory is already a thin wrapper over `src/` for exactly this reason.
 */

/** Apple's own maximum is six months. 180 days leaves room rather than landing on the cap. */
export const APPLE_CLIENT_SECRET_LIFETIME_SECONDS = 180 * 24 * 60 * 60;

export const APPLE_TEAM_ID = "D26WGBJ7D3";

/**
 * Derived rather than written out. Apple requires the Services ID to differ from the app's
 * bundle identifier, and the convention here is the bundle id plus `.web` — so this follows
 * `BUNDLE_ID` instead of being a second copy of it that a rename would silently strand.
 */
export const APPLE_SERVICES_ID = `${BUNDLE_ID}.web`;

type AppleClientSecretInput = {
  privateKey: string;
  keyId: string;
  teamId: string;
  clientId: string;
  now?: Date;
};

export type AppleClientSecret = {
  token: string;
  issuedAt: Date;
  expiresAt: Date;
};

function jsonSegment(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function requiredValue(value: string, name: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${name} must not be empty`);
  return trimmed;
}

/** Generates Apple's ES256 client-secret JWT with a conservative 180-day lifetime. */
export function generateAppleClientSecret(input: AppleClientSecretInput): AppleClientSecret {
  const keyId = requiredValue(input.keyId, "Key ID");
  const teamId = requiredValue(input.teamId, "Team ID");
  const clientId = requiredValue(input.clientId, "Services ID");
  const issuedAtSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const expiresAtSeconds = issuedAtSeconds + APPLE_CLIENT_SECRET_LIFETIME_SECONDS;
  const header = jsonSegment({ alg: "ES256", kid: keyId, typ: "JWT" });
  const payload = jsonSegment({
    iss: teamId,
    iat: issuedAtSeconds,
    exp: expiresAtSeconds,
    aud: "https://appleid.apple.com",
    sub: clientId,
  });
  const signingInput = `${header}.${payload}`;
  // `ieee-p1363` is load-bearing and is the detail this whole function turns on. Node's
  // default is DER, and a DER signature produces a JWT Apple rejects with an error that
  // does not mention encoding — so getting it wrong looks like a bad key for as long as it
  // takes someone to suspect the signature format.
  const signature = sign("sha256", Buffer.from(signingInput), {
    key: input.privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");

  return {
    token: `${signingInput}.${signature}`,
    issuedAt: new Date(issuedAtSeconds * 1000),
    expiresAt: new Date(expiresAtSeconds * 1000),
  };
}
