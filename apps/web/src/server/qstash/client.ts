export {
  REMINDER_KINDS,
  arrivalNudgeSchedule,
  isArrivalNudge,
  isReminderKind,
  reminderTimes,
  type ArrivalNudgeKind,
  type ReminderKind,
} from "@campus-ball/shared/reminders";

export type QStashSchedule = {
  scheduleId: string;
  cron: string;
  destination: string;
};

export type QStashClient = {
  publish(args: {
    destination: string;
    body: string;
    notBefore: Date;
    immediate?: boolean;
    deduplicationId: string;
  }): Promise<string>;
  cancel(messageId: string): Promise<void>;
  /**
   * A *recurring* job, as opposed to `publish`'s single delayed one.
   *
   * Verified against Upstash's published API rather than assumed, because this module has
   * already paid for guessing at QStash's request shape once: `POST /v2/schedules/{destination}`
   * with the cron in an `Upstash-Cron` header. A timezone is expressed inside the
   * expression as a `CRON_TZ=` prefix — `CRON_TZ=America/Detroit 0 18 * * *` — and all
   * IANA zones are accepted. There is no separate timezone header.
   */
  createSchedule(args: { destination: string; body: string; cron: string }): Promise<string>;
  listSchedules(): Promise<QStashSchedule[]>;
};

/**
 * Turns a rejected publish into an error that says *why*.
 *
 * The status alone was all this threw, and it cost an evening: three failed attempts to
 * call a ball produced `QStash publish failed with 400` and nothing else, so every theory
 * about the cause — read-only token, wrong region, percent-encoded destination — had to be
 * argued from the outside. QStash puts its reason in the response body and we discarded it.
 * That is the same defect CV-22 fixed one layer up, in the layer that fix was diagnosing.
 *
 * **Nothing here may include the token.** The destination and base URL are safe and are the
 * two values most likely to be wrong: a `BETTER_AUTH_URL` without a protocol, or a
 * `QSTASH_URL` pointing at the wrong region, both produce a 400 that looks identical from
 * the status code alone.
 */
async function publishFailure(response: Response, destination: string, baseUrl: string): Promise<Error> {
  const detail = (await response.text().catch(() => "")).trim();
  return new Error(
    `QStash publish failed with ${response.status}` +
      (detail === "" ? " (empty response body)" : `: ${detail.slice(0, 400)}`) +
      ` [baseUrl=${baseUrl} destination=${destination}]`,
  );
}

export function createQStashClient(args: {
  token: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
}): QStashClient {
  const baseUrl = (args.baseUrl ?? "https://qstash.upstash.io").replace(/\/$/, "");
  const fetcher = args.fetcher ?? fetch;
  return {
    async publish(message) {
      /**
       * The destination is appended **raw**, not percent-encoded.
       *
       * It was encoded, and that returned `400` from Upstash for every publish — the
       * first three real attempts to call a ball in production, on 2026-08-15. QStash
       * requires the destination to be "prefixed with a valid protocol", and
       * `encodeURIComponent` turns `https://` into `https%3A%2F%2F`, which fails that
       * check before anything else is looked at.
       *
       * Verified against Upstash's own SDK rather than reasoned about: `@upstash/qstash`
       * builds the request as `new URL([baseUrl, ...path].join("/"))` with
       * `path: ["v2", "publish", getRequestPath(request)]`, and `getRequestPath` returns
       * `request.url` untouched. No encoding at any layer.
       *
       * This could not be caught by the existing test, which asserted the encoded string
       * against a mocked fetcher — it restated the implementation rather than describing
       * what QStash accepts, so it agreed with the bug. See the test for the replacement.
       */
      const response = await fetcher(
        `${baseUrl}/v2/publish/${message.destination}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${args.token}`,
            "Content-Type": "application/json",
            // QStash accepts whole seconds. Rounding up prevents an end-of-match job
            // with millisecond precision from being delivered just before check-in closes.
            ...(message.immediate ? {} : { "Upstash-Not-Before": String(Math.ceil(message.notBefore.getTime() / 1000)) }),
            "Upstash-Deduplication-Id": message.deduplicationId,
            "Upstash-Retries": "3",
          },
          body: message.body,
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!response.ok) throw await publishFailure(response, message.destination, baseUrl);
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== "object" || !("messageId" in payload) ||
          typeof payload.messageId !== "string") {
        throw new Error("QStash publish returned no message id");
      }
      return payload.messageId;
    },
    async createSchedule(schedule) {
      // Destination appended raw, for the same reason `publish` does it: QStash requires a
      // destination "prefixed with a valid protocol", and percent-encoding `https://`
      // fails that check before anything else is looked at. That cost the first three real
      // attempts to call a ball, and it would fail identically here.
      const response = await fetcher(
        `${baseUrl}/v2/schedules/${schedule.destination}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${args.token}`,
            "Content-Type": "application/json",
            "Upstash-Cron": schedule.cron,
            "Upstash-Retries": "3",
          },
          body: schedule.body,
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!response.ok) {
        const detail = (await response.text().catch(() => "")).trim();
        throw new Error(
          `QStash schedule creation failed with ${response.status}` +
            (detail === "" ? " (empty response body)" : `: ${detail.slice(0, 400)}`) +
            ` [baseUrl=${baseUrl} destination=${schedule.destination} cron=${schedule.cron}]`,
        );
      }
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== "object" || !("scheduleId" in payload) ||
          typeof payload.scheduleId !== "string") {
        throw new Error("QStash schedule creation returned no schedule id");
      }
      return payload.scheduleId;
    },
    async listSchedules() {
      const response = await fetcher(`${baseUrl}/v2/schedules`, {
        method: "GET",
        headers: { Authorization: `Bearer ${args.token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => "")).trim();
        throw new Error(
          `QStash schedule listing failed with ${response.status}` +
            (detail === "" ? " (empty response body)" : `: ${detail.slice(0, 400)}`),
        );
      }
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) throw new Error("QStash schedule listing returned no array");
      // Read defensively: the response carries a dozen operational fields we do not use,
      // and a schedule missing the three we do is worse to act on than to skip.
      return payload.flatMap((entry: unknown) => {
        if (!entry || typeof entry !== "object") return [];
        const { scheduleId, cron, destination } = entry as Record<string, unknown>;
        return typeof scheduleId === "string" && typeof cron === "string" &&
          typeof destination === "string"
          ? [{ scheduleId, cron, destination }]
          : [];
      });
    },
    async cancel(messageId) {
      const response = await fetcher(`${baseUrl}/v2/messages/${encodeURIComponent(messageId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${args.token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok && response.status !== 404) {
        // Same reasoning as `publishFailure`: a cancellation that fails silently leaves
        // reminders scheduled for a match nobody is playing, and the status alone would
        // not say why. `cancellationResults` records the outcome per message, so this
        // message is what a `qstash.cancel_failed` event is eventually explained by.
        const detail = (await response.text().catch(() => "")).trim();
        throw new Error(
          `QStash cancellation failed with ${response.status}` +
            (detail === "" ? " (empty response body)" : `: ${detail.slice(0, 400)}`),
        );
      }
    },
  };
}

export function qstashClientFromEnv(): QStashClient | null {
  const token = process.env["QSTASH_TOKEN"];
  if (!token) {
    if (process.env["NODE_ENV"] === "production") throw new Error("QSTASH_TOKEN is required in production");
    return null;
  }
  if (process.env["NODE_ENV"] === "production" &&
      (!process.env["QSTASH_CURRENT_SIGNING_KEY"] || !process.env["QSTASH_NEXT_SIGNING_KEY"])) {
    throw new Error("QSTASH_CURRENT_SIGNING_KEY and QSTASH_NEXT_SIGNING_KEY are required in production");
  }
  /**
   * **There is deliberately no `QSTASH_URL` guard here, and this comment is the tombstone
   * for the one that was — corrected once the real error was read.**
   *
   * A guard was added on 2026-08-16 requiring `QSTASH_URL` in production. It was reverted
   * during an incident on the theory that it was breaking match creation. **That theory was
   * wrong, and so was the first version of this comment**, which asserted the variable was
   * not set on Vercel. It is: the production log shows
   * `baseUrl=https://qstash-us-east-1.upstash.io`. The absence was in a local `.env.local`,
   * and a local absence was read as a fact about the deployment.
   *
   * The actual failure was `412 quota maxDelay exceeded` — the web form defaulted to a
   * kickoff seven days out and `attendance_close` fires after the final whistle, so it
   * asked QStash to hold a message past its seven-day limit. Nothing to do with this
   * variable.
   *
   * The guard is still not restored, on its own merits rather than the incident's: it
   * asserted a precondition from a document, and a wrong region is better caught where it
   * is *observed* — `publishFailure` already names `baseUrl`, which is precisely how the
   * real bug was found. Restoring it would add a production-only branch that nothing can
   * exercise before deploying, which is the class this repo has now been bitten by twice.
   */
  return createQStashClient({ token, baseUrl: process.env["QSTASH_URL"] });
}

/**
 * `||` rather than `??`, and the difference is a real failure rather than a style choice.
 *
 * `??` falls through only on `null`/`undefined`. An environment variable that is *defined
 * and empty* is a string, so `QSTASH_CALLBACK_BASE_URL=""` was not nullish, the fallback
 * to `BETTER_AUTH_URL` never ran, and this threw
 * "QSTASH_CALLBACK_BASE_URL or BETTER_AUTH_URL is required" while `BETTER_AUTH_URL` was
 * set correctly the whole time — a message naming the variable that was fine.
 *
 * Set-but-empty is not a contrived state: it is what the Vercel dashboard produces when a
 * variable is added and its value left blank, and what `QSTASH_CALLBACK_BASE_URL=` in an
 * env file means. `env.ts` already settled this for the rest of the app —
 * `optional()` is `process.env[name] || undefined`, using `||` for exactly this reason —
 * and this line was the one place that did not follow it.
 *
 * The consequence is not local: reminder scheduling is mandatory, so `create` deletes the
 * half-made match and tells the host it failed. One blank field, and no ball can be called.
 */
/**
 * The base every QStash callback is built from, resolved once.
 *
 * Split out so `qstashCallbackUrl` and `qstashDemoReseedUrl` cannot disagree about which
 * variable wins or about the trailing slash — two callbacks with two copies of this is how
 * one of them ends up pointing somewhere the other does not.
 */
function qstashCallbackBase(): string {
  const base = process.env["QSTASH_CALLBACK_BASE_URL"] || process.env["BETTER_AUTH_URL"];
  if (!base) throw new Error("QSTASH_CALLBACK_BASE_URL or BETTER_AUTH_URL is required");
  return base.replace(/\/$/, "");
}

/**
 * Where the weekly demo-match reseed is delivered.
 *
 * Same base as the reminder callback, so a deployment that can schedule reminders can
 * schedule this too and there is no second variable to forget.
 */
export function qstashDemoReseedUrl(): string {
  return `${qstashCallbackBase()}/api/webhooks/qstash/demo-reseed`;
}

export function qstashRatingRevealUrl(): string {
  return `${qstashCallbackBase()}/api/webhooks/qstash/rating-reveal`;
}

export function qstashRatingFollowupUrl(): string {
  return `${qstashCallbackBase()}/api/webhooks/qstash/rating-followup`;
}

export function qstashRatingReminderUrl(): string {
  return `${qstashCallbackBase()}/api/webhooks/qstash/rating-reminder`;
}

export function qstashCallbackUrl(): string {
  return `${qstashCallbackBase()}/api/webhooks/qstash/reminder`;
}
