/**
 * Better Auth browser client. The counterpart to `auth.ts`, which is server-only —
 * importing that from a Client Component would pull the Drizzle adapter and the
 * `BETTER_AUTH_SECRET` into the browser bundle.
 *
 * `baseURL` is deliberately unset. The client defaults to the current origin, which is
 * what we want on every deployment: hardcoding one would make a preview deploy sign
 * people into production.
 */

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signOut, useSession } = authClient;
