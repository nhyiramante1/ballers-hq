import { env } from "@/lib/env";
import { createApnsTokenProvider } from "./apns-token";
import { createApnsSender, type ApnsEnvironment, type ApnsSender } from "./apns";

/**
 * The one sender the runtime uses, and the one provider token behind it.
 *
 * **Module scope is the point, not a shortcut.** Apple rejects minting a provider token more
 * than once per 20 minutes with `TooManyProviderTokenUpdates`, so a provider built per
 * request would lock the app out of sending during a fan-out — Codex New's binding note on
 * part 2b. One provider per process, reused until its own 45-minute refresh window passes.
 */
let cached: ApnsSender | null = null;

/**
 * Sandbox unless explicitly told otherwise, and **the default is the safe direction**: a
 * production token rejected by sandbox answers `BadDeviceToken`, which this treats as a dead
 * token and retires — annoying but self-correcting on the next app launch. A sandbox token
 * sent to production silently fails to arrive with a 200, which is unfalsifiable from here.
 *
 * A TestFlight build is a *production* build, so the first real device test needs
 * `APNS_ENVIRONMENT=production` set in Vercel. Named rather than inferred from `NODE_ENV`:
 * this project's staging and production run the same build, and inferring it is how the
 * two environments get silently crossed.
 */
export function apnsEnvironment(): ApnsEnvironment {
  return process.env.APNS_ENVIRONMENT === "production" ? "production" : "sandbox";
}

/**
 * Returns `null` when APNs is not configured, which is the ordinary state in development.
 *
 * A null sender is not a silent failure: `sendReminderPush` is simply not called, and the
 * webhook says so in its response. The alternative — a no-op sender that reports success —
 * would make a broken production deploy look identical to a working one.
 */
export function apnsSender(): ApnsSender | null {
  if (!env.apns) return null;
  cached ??= createApnsSender({
    tokenProvider: createApnsTokenProvider(env.apns),
    environment: apnsEnvironment(),
  });
  return cached;
}
