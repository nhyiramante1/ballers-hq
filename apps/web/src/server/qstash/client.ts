export { reminderTimes, type ReminderKind } from "@campus-ball/shared/reminders";

export type QStashClient = {
  publish(args: {
    destination: string;
    body: string;
    notBefore: Date;
    deduplicationId: string;
  }): Promise<string>;
  cancel(messageId: string): Promise<void>;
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
            "Upstash-Not-Before": String(Math.ceil(message.notBefore.getTime() / 1000)),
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
   * The fourth required variable, which this guard was missing.
   *
   * `createQStashClient` falls back to `https://qstash.upstash.io`, and that default is
   * wrong for this deployment: the QStash instance is provisioned in **US** region, and
   * the default is the EU-era global host. `publishFailure` above already names
   * "`QSTASH_URL` pointing at the wrong region" as one of the two values most likely to
   * be behind an otherwise identical 400.
   *
   * Unset in production, every publish fails — and it fails at match creation, where
   * `create` deletes the half-made match and tells the host it did not work. So the
   * symptom is "nobody can call a ball at all", discovered in production, which is
   * exactly what the two guards above exist to prevent. Left out, the deployment fact
   * that this variable is required lived only on the board.
   *
   * Absent outside production for the same reason as the others: local development runs
   * against whatever default is convenient and is never publishing for real.
   */
  if (process.env["NODE_ENV"] === "production" && !process.env["QSTASH_URL"]) {
    throw new Error("QSTASH_URL is required in production");
  }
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
export function qstashCallbackUrl(): string {
  const base = process.env["QSTASH_CALLBACK_BASE_URL"] || process.env["BETTER_AUTH_URL"];
  if (!base) throw new Error("QSTASH_CALLBACK_BASE_URL or BETTER_AUTH_URL is required");
  return `${base.replace(/\/$/, "")}/api/webhooks/qstash/reminder`;
}
