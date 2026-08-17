import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  createApnsTokenProvider,
  signApnsToken,
  TOKEN_REFRESH_MS,
  type ApnsCredentials,
} from "./apns-token";

/**
 * A real P-256 key, generated per run rather than a fixture.
 *
 * The alternative is committing a private key to the repository, which is the wrong habit
 * to establish even for a test key nobody uses. Generating one also proves the code works
 * against any conforming key rather than one specific blob.
 */
function credentials(): ApnsCredentials & { publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return { privateKey, publicKey, keyId: "ABC1234567", teamId: "D26WGBJ7D3" };
}

function decodeSegment(segment: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

describe("the APNs provider token", () => {
  it("carries the claims Apple reads, in the places it reads them", () => {
    const creds = credentials();
    const issuedAt = new Date("2026-08-16T12:00:00.000Z");

    const [header, payload] = signApnsToken(creds, issuedAt).split(".");

    // `kid` belongs in the header and `iss` in the payload. Swapping them produces a
    // structurally valid JWT that Apple refuses, with nothing wrong in the key.
    expect(decodeSegment(header!)).toEqual({ alg: "ES256", kid: "ABC1234567" });
    // 1786881600 is 2026-08-16T12:00:00Z in **seconds**. Pinned as a literal rather than
    // recomputed from the same expression the implementation uses, which would agree with a
    // milliseconds bug rather than catch it — and that bug is a real one: Apple rejects an
    // `iat` in the future, and a milliseconds value reads as the year 58,600, so every send
    // fails authentication while the key and the claims look perfectly correct.
    expect(decodeSegment(payload!)).toEqual({ iss: "D26WGBJ7D3", iat: 1786881600 });
  });

  /**
   * The signature has to verify, and in the JOSE encoding rather than DER.
   *
   * Node signs ECDSA as DER by default. A DER signature is perfectly well-formed and Apple
   * rejects it — the failure would look like bad credentials rather than bad encoding, which
   * is how an afternoon goes into checking a key that was never the problem. `ieee-p1363`
   * produces the raw r||s pair JOSE requires, and P-256 makes that exactly 64 bytes.
   */
  it("produces a signature that verifies as raw r||s, not DER", () => {
    const creds = credentials();
    const token = signApnsToken(creds, new Date("2026-08-16T12:00:00.000Z"));
    const [header, payload, signature] = token.split(".");

    const raw = Buffer.from(signature!, "base64url");
    expect(raw).toHaveLength(64);

    const verified = createVerify("SHA256")
      .update(`${header}.${payload}`)
      .verify({ key: creds.publicKey, dsaEncoding: "ieee-p1363" }, raw);
    expect(verified).toBe(true);
  });

  it("rejects a signature made with a different key, so the check above means something", () => {
    const creds = credentials();
    const other = credentials();
    const token = signApnsToken(creds, new Date("2026-08-16T12:00:00.000Z"));
    const [header, payload, signature] = token.split(".");

    const verified = createVerify("SHA256")
      .update(`${header}.${payload}`)
      .verify(
        { key: other.publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature!, "base64url"),
      );
    expect(verified).toBe(false);
  });

  it("is base64url, with no padding or characters that need escaping in a header", () => {
    const token = signApnsToken(credentials(), new Date("2026-08-16T12:00:00.000Z"));

    // It travels in an `authorization` header. `+`, `/` and `=` are what standard base64
    // would add, and they do not belong there.
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });
});

describe("the provider token cache", () => {
  /**
   * Apple refuses a *new* token minted within 20 minutes of the last one
   * (`TooManyProviderTokenUpdates`). Signing per request would therefore fail under exactly
   * the load that matters — a reminder fanning out to a whole squad at once.
   */
  it("reuses one token across calls inside the refresh window", () => {
    const provider = createApnsTokenProvider(credentials());
    const start = new Date("2026-08-16T12:00:00.000Z");

    const first = provider(start);
    const soon = provider(new Date(start.getTime() + TOKEN_REFRESH_MS - 1000));

    expect(soon).toBe(first);
  });

  /** And a token older than an hour is refused as `ExpiredProviderToken`, so it must roll. */
  it("mints a fresh token once the window passes", () => {
    const provider = createApnsTokenProvider(credentials());
    const start = new Date("2026-08-16T12:00:00.000Z");

    const first = provider(start);
    const later = provider(new Date(start.getTime() + TOKEN_REFRESH_MS + 1000));

    expect(later).not.toBe(first);
    expect(decodeSegment(later.split(".")[1]!)["iat"]).not.toEqual(
      decodeSegment(first.split(".")[1]!)["iat"],
    );
  });

  it("refreshes well inside Apple's one-hour expiry and well outside its 20-minute floor", () => {
    // Pinned as a property rather than restating the constant: both bounds are Apple's and
    // a change that breaks either is a change that gets tokens rejected in production.
    expect(TOKEN_REFRESH_MS).toBeGreaterThan(20 * 60 * 1000);
    expect(TOKEN_REFRESH_MS).toBeLessThan(60 * 60 * 1000);
  });

  it("keeps two providers independent, so a credential change cannot reuse an old token", () => {
    const start = new Date("2026-08-16T12:00:00.000Z");
    const first = createApnsTokenProvider(credentials())(start);
    const second = createApnsTokenProvider(credentials())(start);

    expect(second).not.toBe(first);
  });
});
