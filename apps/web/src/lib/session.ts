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
