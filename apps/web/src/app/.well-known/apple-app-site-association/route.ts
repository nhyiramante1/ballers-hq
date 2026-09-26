import { BUNDLE_ID } from "@campus-ball/shared/config";

import { APPLE_TEAM_ID } from "@/lib/apple-client-secret";

/**
 * The domain half of universal links — CV-43.
 *
 * Apple fetches this to decide whether this site may open the app. With it, a shared
 * `/m/{slug}` link opens the match screen; without it, the same link opens the web poster —
 * the surface built for strangers — for somebody who already has the app installed.
 *
 * ## Why this is a route and not a file in `public/`
 *
 * **Apple requires `application/json` and rejects anything else.** The file has no
 * extension, so Next's static handler serves it as `application/octet-stream`, which fails.
 * The failure is also invisible from this side: iOS reports nothing, the link simply opens
 * Safari, and there is no log anywhere in this system saying why. A route sets the header
 * explicitly.
 *
 * **No `.json` extension, and no redirect.** Apple fetches this exact path and does not
 * follow redirects for it.
 *
 * ## The Team ID is imported, not configured
 *
 * **The first version of this file read an invented `APPLE_TEAM_ID` environment variable**
 * that existed nowhere else in the repository, so a normal deploy would have returned 503
 * forever — and it shipped with a test asserting that 503 as the expected path, which made
 * the repository's own configuration look like the failure case. Caught in review by
 * Codex New.
 *
 * The value is a **public identifier**, not a secret: it already sits in
 * `apple-client-secret.ts` as a committed constant and in `.env.example` as `APNS_TEAM_ID`.
 * Importing the existing declaration means there is no configuration step, nothing to forget
 * at deploy time, and no second copy to drift — the same argument `APPLE_SERVICES_ID` makes
 * one line below it.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(
    JSON.stringify({
      applinks: {
        details: [
          {
            appIDs: [`${APPLE_TEAM_ID}.${BUNDLE_ID}`],
            /**
             * Scoped to the share path deliberately, rather than claiming the whole origin.
             * `/` would hand the app every link on this domain — including `/sign-in`, whose
             * OAuth round trip has to complete in a browser. An app that intercepts its own
             * sign-in redirect is a hard failure to diagnose and an easy one to cause.
             */
            components: [
              { "/": "/m/*", comment: "A shared match poster" },
              { "/": "/s/*", comment: "A public squad invitation" },
            ],
          },
        ],
      },
    }),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        // Apple caches this aggressively anyway; a short max-age keeps a correction from
        // being stuck behind an intermediary as well.
        "cache-control": "public, max-age=300",
      },
    },
  );
}
