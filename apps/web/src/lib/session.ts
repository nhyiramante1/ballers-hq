/**
 * Server-side session reads.
 *
 * Wrapped in React's `cache` so a render pass that asks twice — a layout and a page, say —
 * costs one lookup rather than two. Next's own authentication guide calls this out
 * specifically; without it, session data in shell UI re-queries per component.
 *
 * Keep the `await headers()` inside this function rather than at the top of a layout.
 * A top-level await on `headers()` in a layout holds `{children}` behind it and delays
 * the first streamed chunk for the whole segment.
 *
 * The pure `sessionSummary` lives in `session-summary.ts`, not here — importing this
 * module runs `auth.ts`'s env assertion, which a string-formatting rule has no business
 * requiring.
 */

import { cache } from "react";
import { headers } from "next/headers";
import { auth, type Session } from "./auth";

export const getSession = cache(async (): Promise<Session | null> => {
  return auth.api.getSession({ headers: await headers() });
});

async function activeUserId(session: Session | null): Promise<string | null> {
  if (!session) return null;
  const [{ getDb }, { assertActiveAccount }, { ApiError }] = await Promise.all([
    import("@campus-ball/db"),
    import("@/server/moderation/service"),
    import("@/server/errors"),
  ]);
  try {
    await assertActiveAccount(getDb(), session.user.id);
    return session.user.id;
  } catch (cause) {
    if (cause instanceof ApiError && (cause.code === "not_found" || cause.code === "forbidden")) {
      return null;
    }
    throw cause;
  }
}

/** Request-header form for public Route Handlers. */
export async function getActiveUserIdFromHeaders(requestHeaders: Headers): Promise<string | null> {
  return activeUserId(await auth.api.getSession({ headers: requestHeaders }));
}

/** Public pages may personalize only for a session whose account is still active. */
export const getActiveSessionUserId = cache(async (): Promise<string | null> => {
  return activeUserId(await getSession());
});
