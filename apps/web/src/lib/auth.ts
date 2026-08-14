/**
 * Better Auth server instance. Shared by the web app and the Expo client — the mobile
 * app talks to these same endpoints rather than running its own auth.
 *
 * Authentication core. Provider configuration, the profile-aware adapter, and the
 * production provider assertion are load-bearing; see WORKPLAN.md §2 before editing.
 */

import { expo } from "@better-auth/expo";
import { APP_SCHEME } from "@campus-ball/shared/config";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@campus-ball/db";
import { profileAwareDrizzleAdapter } from "@/server/profile/bootstrap";
import { assertAuthProvidersConfigured, env } from "./env";

assertAuthProvidersConfigured();

export const auth = betterAuth({
  secret: env.authSecret,
  baseURL: env.authUrl,
  trustedOrigins: [`${APP_SCHEME}://`],

  database: profileAwareDrizzleAdapter(getDb()),

  // Spread so an unconfigured provider is absent rather than present-and-undefined.
  socialProviders: {
    ...(env.google ? { google: env.google } : {}),
    ...(env.github ? { github: env.github } : {}),
    ...(env.apple ? { apple: env.apple } : {}),
  },

  advanced: {
    database: {
      /**
       * Better Auth generates its own random ids by default. We override to UUIDs so
       * its tables match ours and the contract's `z.uuid()` holds for every id in the
       * system — see packages/db/src/schema.ts.
       */
      generateId: () => crypto.randomUUID(),
    },
  },

  // Expo turns the OAuth callback into a deep link and returns the server-issued cookie
  // to the native client. nextCookies must stay last so it can set outgoing web cookies.
  plugins: [expo(), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
