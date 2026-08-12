/**
 * Better Auth server instance. Shared by the web app and the Expo client — the mobile
 * app talks to these same endpoints rather than running its own auth.
 *
 * FROZEN FILE. Codex must not edit this; ask instead.
 */

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "@campus-ball/db";
import { env } from "./env";

export const auth = betterAuth({
  secret: env.authSecret,
  baseURL: env.authUrl,

  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),

  socialProviders: {
    google: env.google,
    github: env.github,
    apple: env.apple,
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

  // Must stay last in the plugin list — it sets cookies on the outgoing response.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
