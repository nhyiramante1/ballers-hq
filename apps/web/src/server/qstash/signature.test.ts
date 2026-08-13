import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyQStashSignature } from "./signature";

function token(args: { key: string; body: string; url: string; now: Date; nbf?: number; exp?: number }) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const seconds = Math.floor(args.now.getTime() / 1000);
  const payload = Buffer.from(JSON.stringify({
    iss: "Upstash",
    sub: args.url,
    nbf: args.nbf ?? seconds - 1,
    exp: args.exp ?? seconds + 60,
    body: createHash("sha256").update(args.body).digest("base64url"),
  })).toString("base64url");
  const signature = createHmac("sha256", args.key).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

describe("verifyQStashSignature", () => {
  const now = new Date("2026-08-13T12:00:00Z");
  const body = JSON.stringify({ matchId: "match", kind: "reconfirm_2h" });
  const url = "https://example.test/api/webhooks/qstash/reminder";

  it("accepts current and next signing keys during rotation", () => {
    for (const key of ["current", "next"]) {
      expect(() => verifyQStashSignature({
        signature: token({ key, body, url, now }), body, url, now,
        currentSigningKey: "current", nextSigningKey: "next",
      })).not.toThrow();
    }
  });

  it.each([
    ["changed body", { body: "{}" }],
    ["wrong destination", { url: `${url}/other` }],
    ["wrong key", { currentSigningKey: "bad", nextSigningKey: "worse" }],
  ])("rejects a token with %s", (_label, change) => {
    expect(() => verifyQStashSignature({
      signature: token({ key: "current", body, url, now }), body, url, now,
      currentSigningKey: "current", nextSigningKey: "next", ...change,
    })).toThrow();
  });

  it("rejects expired and not-yet-valid tokens", () => {
    const seconds = Math.floor(now.getTime() / 1000);
    for (const signature of [
      token({ key: "current", body, url, now, exp: seconds - 1 }),
      token({ key: "current", body, url, now, exp: seconds }),
      token({ key: "current", body, url, now, nbf: seconds + 1 }),
    ]) {
      expect(() => verifyQStashSignature({
        signature, body, url, now,
        currentSigningKey: "current", nextSigningKey: "next",
      })).toThrow();
    }
  });
});
