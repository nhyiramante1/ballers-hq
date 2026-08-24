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

  /**
   * How long a signed-in phone stays signed in — CV-113, tenth amendment, owner-authorised
   * 2026-08-24.
   *
   * **There was no `session` block here at all**, so Better Auth's seven-day default applied and
   * the owner was being logged out roughly weekly. Production confirmed it: every session row
   * measured exactly 7.00 days.
   *
   * **`updateAge` is what makes this a sliding window rather than a countdown.** A session older
   * than a day is refreshed on use, so the expiry moves forward every day the app is opened —
   * that mechanism was already working before this change (one production row had slid to 8.21
   * days). Only the ceiling was short. With ninety days, anyone who opens the app once a term
   * never sees a login screen again, which also spans a summer break for a campus squad.
   *
   * **The cost, recorded rather than assumed away:** a longer session is a longer window in which
   * a stolen device stays signed in. Weighed against three things — the token lives in the device
   * keychain rather than AsyncStorage, account deletion invalidates sessions immediately since
   * CV-104B made `requireUserId` require the durable `accounts` row, and this app holds nothing
   * more sensitive than who turned up to football. **Ninety days is a judgement, not a standard.**
   * Lowering it is a one-line change and a redeploy, and needs no new build.
   */
  session: {
    expiresIn: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
  },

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
