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
 * **Explicit or nothing. The silent sandbox default was a blocker and the reasoning behind
 * it was wrong.**
 *
 * I argued that defaulting to sandbox failed safe, because a production token rejected there
 * answers `BadDeviceToken` and would self-correct. Codex New showed it does the opposite: the
 * old `deliveryOutcome` retired on `BadDeviceToken`, so a missing or misspelled value would
 * **delete every valid TestFlight token in the table** — and not once, because the app
 * re-registers on launch and the next reminder deletes the row again. The retirement rule is
 * fixed separately; this makes the setting impossible to get wrong by omission.
 *
 * Named rather than inferred from `NODE_ENV`: this project's staging and production run the
 * same build, and inferring it is how the two environments get silently crossed. **A
 * TestFlight build is a production build**, so device testing needs `production`.
 */
export function apnsEnvironment(): ApnsEnvironment {
  const value = process.env.APNS_ENVIRONMENT;
  if (value === "production" || value === "sandbox") return value;
  throw new Error(
    "APNS_ENVIRONMENT must be \"sandbox\" or \"production\" when APNs is configured. " +
      "See .env.example. A TestFlight build is a production build.",
  );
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

/**
 * Resolve the optional sender for a best-effort, post-commit notification.
 *
 * Runtime configuration errors stay visible to startup checks, but they must not turn a
 * successfully validated match action into an unavailable one. Callers use this only after
 * the durable action has committed and only when that action actually produced a notification.
 */
export function bestEffortApnsSender(): ApnsSender | null {
  try {
    return apnsSender();
  } catch {
    return null;
  }
}
