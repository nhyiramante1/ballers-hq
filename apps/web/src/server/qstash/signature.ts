import { createHash, createHmac, timingSafeEqual } from "node:crypto";

type Claims = { iss: unknown; sub: unknown; exp: unknown; nbf: unknown; body: unknown };

function decodeClaims(encoded: string): Claims {
  const parsed: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid QStash claims");
  return parsed as Claims;
}

function signatureMatches(input: string, signature: string, key: string): boolean {
  const expected = createHmac("sha256", key).update(input).digest();
  const actual = Buffer.from(signature, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function verifyQStashSignature(args: {
  signature: string;
  body: string;
  url: string;
  currentSigningKey: string;
  nextSigningKey: string;
  now?: Date;
}): void {
  const parts = args.signature.split(".");
  if (parts.length !== 3) throw new Error("Invalid QStash signature");
  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) throw new Error("Invalid QStash signature");
  const signed = `${header}.${payload}`;
  if (!signatureMatches(signed, signature, args.currentSigningKey) &&
      !signatureMatches(signed, signature, args.nextSigningKey)) {
    throw new Error("Invalid QStash signature");
  }
  const claims = decodeClaims(payload);
  const now = Math.floor((args.now ?? new Date()).getTime() / 1000);
  const bodyHash = createHash("sha256").update(args.body).digest("base64url");
  if (claims.iss !== "Upstash" || claims.sub !== args.url ||
      typeof claims.exp !== "number" || now >= claims.exp ||
      typeof claims.nbf !== "number" || now < claims.nbf ||
      typeof claims.body !== "string" || claims.body.replace(/=+$/, "") !== bodyHash) {
    throw new Error("Invalid QStash claims");
  }
}
