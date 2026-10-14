import { connect, constants, type ClientHttp2Session } from "node:http2";
import { BUNDLE_ID } from "@campus-ball/shared/config";
import type { ApnsTokenProvider } from "./apns-token";

/**
 * The APNs transport — CB-14 part 3, and the piece that makes this a reminder product
 * rather than a scheduler that writes rows.
 *
 * **`node:http2`, not `fetch`.** APNs speaks HTTP/2 only, and Node's `fetch` (undici) does
 * not do HTTP/2 — a request would fail at the protocol level with an error that reads like
 * a network fault rather than a wrong client. `node:http2` is built in, which also matters
 * here: adding `@parse/node-apn` needs an install, and installs in this project belong to
 * the owner.
 *
 * **One session per send, closed afterwards.** Apple prefers a long-lived connection and
 * this deliberately does not keep one: on serverless the process is frozen between
 * invocations, so a cached session is usually a dead socket that fails on first use and
 * looks like an APNs outage. A reminder fan-out is a handful of requests a few times an
 * hour; the connection cost is not the thing to optimise, and a wrong reconnection story is.
 */

/** Apple's two environments. A token minted for one is rejected by the other. */
export const APNS_HOSTS = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
} as const;

export type ApnsEnvironment = keyof typeof APNS_HOSTS;

/**
 * Bounds a fan-out that would otherwise hang the invocation. Generous next to Apple's
 * ordinary latency and far inside any platform function limit, so it fires only when
 * something is genuinely wrong.
 */
export const SESSION_TIMEOUT_MS = 10_000;

/**
 * **A TestFlight build is a production build and uses the production host**, while a build
 * installed from Xcode or an Expo dev client uses sandbox. This is the single most common
 * way a correct integration produces `BadDeviceToken` and reads as bad credentials: the
 * token is fine, it is simply from the other environment.
 */
export function apnsHost(environment: ApnsEnvironment): string {
  return APNS_HOSTS[environment];
}

type PushNotificationCopy = {
  title: string;
  body: string;
  /** Lets a newer client enter the notification's owning mode before opening its route. */
  mode?: "playing" | "organizing";
  /** iOS interactive category. Older installed clients harmlessly ignore this APS key. */
  categoryIdentifier?: string;
};

export type PushNotification = PushNotificationCopy & (
  | {
      /** Match slug retained for installed builds that predate URL payloads. */
      slug: string;
      url?: string;
    }
  | {
      /** Non-match deep-link target. */
      url: string;
      slug?: never;
    }
);

/**
 * Apple's envelope.
 *
 * `apns-priority: 10` and `alert` together are what put this on a lock screen. `interruption-level`
 * is deliberately left at its default: a five-a-side reminder is not time-sensitive in the
 * sense Apple means, and claiming otherwise is how an app earns a summary demotion.
 */
export function notificationBody(notification: PushNotification): string {
  const url = notification.url ?? `/m/${notification.slug}`;
  return JSON.stringify({
    aps: {
      alert: { title: notification.title, body: notification.body },
      sound: "default",
      ...(notification.categoryIdentifier ? { category: notification.categoryIdentifier } : {}),
    },
    // Expo Router reads this when a notification is tapped. Keep `slug` beside it so an
    // older installed build can still understand notifications created during the rollout.
    url,
    ...(notification.mode === undefined ? {} : { mode: notification.mode }),
    ...(notification.slug ? { slug: notification.slug } : {}),
  });
}

/**
 * What to do about one device, given Apple's answer.
 *
 * Pure, and separated from the request for the reason every decision function in this
 * codebase is: the interesting behaviour is the classification, and it should be assertable
 * without a socket.
 *
 * - **410 `Unregistered` is the only retirement signal.** It is Apple stating that this
 *   device no longer has the app. Nothing else in this system removes a `push_tokens` row,
 *   so this is the self-healing part: without it the table only grows and every send repeats
 *   the same failure.
 * - **400 `BadDeviceToken` is NOT proof the device is dead**, and treating it as such was a
 *   blocker Codex New raised on the first version of this file. Apple answers it for a
 *   *production* token sent to the sandbox host — so one wrong `APNS_ENVIRONMENT` deletes
 *   every valid TestFlight token in the table. Worse, it does not self-correct: the app
 *   re-registers on launch and the next reminder deletes the row again. A token that really
 *   is malformed simply fails every time, which is visible in the logs and costs nothing.
 * - **429 and 5xx are Apple's problem and may succeed later.** A token deleted on a
 *   transient 503 is gone for good and that device goes silent until the app re-registers.
 */
export type DeliveryOutcome = "delivered" | "retire_token" | "failed";

export function deliveryOutcome(status: number): DeliveryOutcome {
  if (status === 200) return "delivered";
  if (status === 410) return "retire_token";
  return "failed";
}

export type DeviceResult = {
  token: string;
  status: number;
  reason?: string;
  outcome: DeliveryOutcome;
};

function requestOne(
  session: ClientHttp2Session,
  args: { deviceToken: string; providerToken: string; body: string },
): Promise<DeviceResult> {
  return new Promise((resolve) => {
    const stream = session.request({
      [constants.HTTP2_HEADER_METHOD]: "POST",
      [constants.HTTP2_HEADER_PATH]: `/3/device/${args.deviceToken}`,
      authorization: `bearer ${args.providerToken}`,
      "apns-topic": BUNDLE_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
    });

    let status = 0;
    let payload = "";
    stream.setEncoding("utf8");
    stream.on("response", (headers) => {
      status = Number(headers[constants.HTTP2_HEADER_STATUS] ?? 0);
    });
    stream.on("data", (chunk: string) => { payload += chunk; });
    stream.on("end", () => {
      // Apple returns `{"reason":"..."}` on failure and an empty body on success. The reason
      // is the whole diagnosis — CV-26 is on this board because a client threw a status and
      // discarded the body that said why.
      let reason: string | undefined;
      if (payload.length > 0) {
        try {
          const parsed: unknown = JSON.parse(payload);
          if (parsed && typeof parsed === "object" && "reason" in parsed) {
            const value = (parsed as { reason: unknown }).reason;
            if (typeof value === "string") reason = value;
          }
        } catch {
          reason = payload.slice(0, 200);
        }
      }
      resolve({
        token: args.deviceToken,
        status,
        reason,
        outcome: deliveryOutcome(status),
      });
    });
    stream.on("error", (error: Error) => {
      // A stream that never got a response is a failure, never a retirement: the token was
      // not judged by Apple at all.
      resolve({ token: args.deviceToken, status: 0, reason: error.message, outcome: "failed" });
    });
    stream.end(args.body);
  });
}

export type ApnsSender = (
  deviceTokens: readonly string[],
  notification: PushNotification,
) => Promise<DeviceResult[]>;

/**
 * Builds the sender around **one provider token for the runtime**.
 *
 * The provider is passed in rather than created here, which is Codex New's binding note on
 * part 2b: Apple rejects minting a new token more than once every 20 minutes with
 * `TooManyProviderTokenUpdates`, so signing per notification would lock the app out of
 * sending during exactly the busy moment a reminder fan-out creates.
 */
export function createApnsSender(args: {
  tokenProvider: ApnsTokenProvider;
  environment: ApnsEnvironment;
  /**
   * Overrides the host derived from `environment`. **The seam exists for one reason**: a
   * connection-level failure is the case that crashed the invocation, and it cannot be
   * reached from a test without an endpoint that refuses. Mocking `node:http2` instead would
   * assert that this code calls a function whose behaviour the test also defines, which is
   * exactly the shape that let `server/qstash/**` agree with its own mistakes for months.
   *
   * Never set in production: `runtime.ts` does not pass it.
   */
  host?: string;
}): ApnsSender {
  return async (deviceTokens, notification) => {
    if (deviceTokens.length === 0) return [];

    const providerToken = args.tokenProvider();
    const body = notificationBody(notification);

    /**
     * **The session's own `error` event is handled, and that was a blocker.** `requestOne`
     * handles per-stream errors, but a connection-level failure — a refused endpoint, DNS,
     * TLS — emits on the *session*, and an unhandled `error` on an EventEmitter takes the
     * process down. On a webhook that means the invocation dies after `recordReminderDue`
     * has already committed, so the QStash retry answers `duplicate` and the fan-out is
     * unrecoverable. Every pending device has to settle as `failed` instead.
     *
     * The timeout exists for the same reason in its quieter form: a session that neither
     * connects nor errors would hang the invocation until the platform killed it, with the
     * same unrecoverable outcome and no log saying why.
     */
    return new Promise<DeviceResult[]>((resolve) => {
      const session = connect(args.host ?? apnsHost(args.environment));
      const settled = new Map<string, DeviceResult>();
      let done = false;

      const finish = () => {
        if (done) return;
        done = true;
        // Whatever has not answered is a failure, never a retirement: those devices were
        // never judged by Apple at all.
        const results = deviceTokens.map((token) =>
          settled.get(token) ?? { token, status: 0, reason: "apns_session_failed", outcome: "failed" as const },
        );
        session.close();
        resolve(results);
      };

      session.on("error", (error: Error) => {
        for (const token of deviceTokens) {
          if (!settled.has(token)) {
            settled.set(token, { token, status: 0, reason: error.message, outcome: "failed" });
          }
        }
        finish();
      });
      session.setTimeout(SESSION_TIMEOUT_MS, () => {
        session.destroy();
        finish();
      });

      // In parallel over one session, which is what HTTP/2 multiplexing is for. A locked
      // match has at most a couple of dozen devices.
      void Promise.all(
        deviceTokens.map(async (deviceToken) => {
          const result = await requestOne(session, { deviceToken, providerToken, body });
          settled.set(deviceToken, result);
        }),
      ).then(finish, finish);
    });
  };
}
