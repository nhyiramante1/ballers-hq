import { readFile } from "node:fs/promises";
import { sign } from "node:crypto";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const APPLE_TEAM_ID = "D26WGBJ7D3";
export const APPLE_SERVICES_ID = "com.nhyiramante.realballers.web";
export const APPLE_CLIENT_SECRET_LIFETIME_SECONDS = 180 * 24 * 60 * 60;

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

async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      "key-file": { type: "string" },
      "key-id": { type: "string" },
      "team-id": { type: "string", default: APPLE_TEAM_ID },
      "client-id": { type: "string", default: APPLE_SERVICES_ID },
    },
    strict: true,
  });
  const keyFile = values["key-file"];
  const keyId = values["key-id"];
  if (!keyFile || !keyId) {
    throw new Error(
      "Usage: pnpm exec tsx apps/web/scripts/generate-apple-client-secret.ts " +
        "--key-file <AuthKey.p8> --key-id <Apple Key ID> " +
        "[--team-id <Team ID>] [--client-id <Services ID>]",
    );
  }
  const privateKey = await readFile(keyFile, "utf8");
  const generated = generateAppleClientSecret({
    privateKey,
    keyId,
    teamId: values["team-id"],
    clientId: values["client-id"],
  });

  process.stdout.write([
    "APPLE_CLIENT_SECRET (copy the value inside the quotes):",
    `APPLE_CLIENT_SECRET=\"${generated.token}\"`,
    "",
    `EXPIRES - RENEW BEFORE: ${generated.expiresAt.toISOString()}`,
    "Apple sign-in will stop when this JWT expires; schedule renewal now.",
    "",
  ].join("\n"));
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => { process.exitCode = 1; });
  });
}
