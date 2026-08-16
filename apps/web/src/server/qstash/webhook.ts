import { ApiError } from "../errors";
import { verifyQStashSignature } from "./signature";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

/**
 * Reads a QStash webhook body, refusing anything it cannot prove QStash sent.
 *
 * **Extracted rather than copied.** This preamble was written once for the reminder route,
 * and the demo-reseed route needs exactly the same thing. Every duplicated rule in this
 * repo has eventually drifted — CV-33 and CV-34 on the client side, and four hand-written
 * copies of the lock transition on the server — so a second copy of the *authentication*
 * on a webhook is not a risk worth taking. It is the only thing standing between the open
 * internet and endpoints that write attendance and reseed public content.
 *
 * The distinction preserved from the original is the part worth keeping:
 *
 * **Missing signing keys are a server configuration failure, not evidence of a forged
 * signature.** They are resolved *outside* the verification try/catch on purpose, so a
 * misconfigured deployment surfaces as a 500 that gets diagnosed, rather than a 401 QStash
 * retries three times and gives up on. Collapsing those two into one error is precisely
 * the CV-22/CV-26 failure — a layer rewriting an unexpected condition into a plausible
 * wrong one, and every diagnosis afterwards argued from the wrong premise.
 */
export async function verifiedQStashBody(request: Request): Promise<string> {
  const body = await request.text();
  const signature = request.headers.get("upstash-signature");
  if (!signature) throw new ApiError("unauthorized", "Missing QStash signature");

  const currentSigningKey = required("QSTASH_CURRENT_SIGNING_KEY");
  const nextSigningKey = required("QSTASH_NEXT_SIGNING_KEY");

  try {
    verifyQStashSignature({
      signature,
      body,
      url: request.url,
      currentSigningKey,
      nextSigningKey,
    });
  } catch {
    throw new ApiError("unauthorized", "Invalid QStash signature");
  }

  return body;
}
