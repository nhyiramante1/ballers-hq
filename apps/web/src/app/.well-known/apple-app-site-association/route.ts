import { BUNDLE_ID } from "@campus-ball/shared/config";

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
 * ## The Team ID
 *
 * Held in `APPLE_TEAM_ID` rather than committed, because it is the one value here that is
 * account-specific — the bundle id is already declared in the frozen config and imported
 * rather than retyped.
 *
 * **A missing Team ID returns 503 rather than a document with a hole in it**, and that is
 * the important decision in this file. Apple's CDN caches what it fetches, so serving a
 * malformed association once can keep universal links broken well after the value is
 * corrected — and the symptom, links opening Safari, looks exactly like not having deployed
 * yet. Failing loudly costs a deploy; failing quietly costs a debugging session against a
 * cache nobody here controls.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const teamId = process.env.APPLE_TEAM_ID;

  if (!teamId) {
    return new Response(
      JSON.stringify({
        error: "APPLE_TEAM_ID is not set, so no valid association can be served.",
      }),
      { status: 503, headers: { "content-type": "application/json" } },
    );
  }

  return new Response(
    JSON.stringify({
      applinks: {
        details: [
          {
            appIDs: [`${teamId}.${BUNDLE_ID}`],
            /**
             * Scoped to the share path deliberately, rather than claiming the whole origin.
             * `/` would hand the app every link on this domain — including `/sign-in`, whose
             * OAuth round trip has to complete in a browser. An app that intercepts its own
             * sign-in redirect is a hard failure to diagnose and an easy one to cause.
             */
            components: [{ "/": "/m/*", comment: "A shared match poster" }],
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
