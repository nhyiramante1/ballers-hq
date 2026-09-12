import { z } from "zod";

import { clientBuildPolicy } from "@/server/client-policy";
import { apiResponse } from "@/server/http";

/**
 * **What the app must be to keep working — CV-181.**
 *
 * Unauthenticated on purpose: a build too old to be allowed in may also be too old to sign in, and
 * asking it to authenticate before it can be told to update is a loop with no way out.
 *
 * **Kept out of `contract.ts`, which is frozen.** Two numbers do not need the shared contract, and
 * the client holds the matching shape locally. If this ever grows past that, it is an owner
 * question, not an author's.
 */
const clientPolicySchema = z.object({
  minimumBuild: z.number().int().nonnegative(),
  recommendedBuild: z.number().int().nonnegative(),
});

/**
 * The thresholds are Vercel environment variables the owner edits, so this must be read per
 * request. A cached answer would keep serving the old numbers after they were deliberately moved.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return apiResponse(async () =>
    clientPolicySchema.parse(
      // Named one at a time rather than handing over the whole environment: these two are the
      // only variables this route may read, and that should be visible here.
      clientBuildPolicy({
        CLIENT_MINIMUM_BUILD: process.env.CLIENT_MINIMUM_BUILD,
        CLIENT_RECOMMENDED_BUILD: process.env.CLIENT_RECOMMENDED_BUILD,
      }),
    ),
  );
}
