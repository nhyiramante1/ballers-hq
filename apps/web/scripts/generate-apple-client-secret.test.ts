import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  APPLE_CLIENT_SECRET_LIFETIME_SECONDS,
  generateAppleClientSecret,
} from "./generate-apple-client-secret";

function decodeJson(segment: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Expected a JWT object segment");
  }
  return parsed as Record<string, unknown>;
}

describe("Apple client-secret generator", () => {
  it("signs a verifiable ES256 JWT with Apple's required claims and visible expiry", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", {
      namedCurve: "P-256",
      privateKeyEncoding: { format: "pem", type: "pkcs8" },
      publicKeyEncoding: { format: "pem", type: "spki" },
    });
    const now = new Date("2026-08-14T19:00:00.987Z");
    const generated = generateAppleClientSecret({
      privateKey,
      keyId: "APPLEKEY1",
      teamId: "D26WGBJ7D3",
      clientId: "com.nhyiramante.realballers.web",
      now,
    });
    const segments = generated.token.split(".");
    expect(segments).toHaveLength(3);
    const [headerSegment, payloadSegment, signatureSegment] = segments;
    if (!headerSegment || !payloadSegment || !signatureSegment) {
      throw new Error("Generator returned an incomplete JWT");
    }

    expect(decodeJson(headerSegment)).toEqual({ alg: "ES256", kid: "APPLEKEY1", typ: "JWT" });
    const payload = decodeJson(payloadSegment);
    expect(payload).toEqual({
      iss: "D26WGBJ7D3",
      iat: Math.floor(now.getTime() / 1000),
      exp: Math.floor(now.getTime() / 1000) + APPLE_CLIENT_SECRET_LIFETIME_SECONDS,
      aud: "https://appleid.apple.com",
      sub: "com.nhyiramante.realballers.web",
    });
    expect(verify(
      "sha256",
      Buffer.from(`${headerSegment}.${payloadSegment}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(signatureSegment, "base64url"),
    )).toBe(true);
    expect(generated.expiresAt.getTime() - generated.issuedAt.getTime())
      .toBe(APPLE_CLIENT_SECRET_LIFETIME_SECONDS * 1000);
  });

  it("rejects missing identifiers instead of producing an unusable credential", () => {
    expect(() => generateAppleClientSecret({
      privateKey: "not reached",
      keyId: " ",
      teamId: "D26WGBJ7D3",
      clientId: "com.nhyiramante.realballers.web",
    })).toThrowError("Key ID must not be empty");
  });
});
