export type ReminderKind = "reconfirm_2h" | "final_20m" | "attendance_close";

export type QStashClient = {
  publish(args: {
    destination: string;
    body: string;
    notBefore: Date;
    deduplicationId: string;
  }): Promise<string>;
  cancel(messageId: string): Promise<void>;
};

export function reminderTimes(kickoffAt: Date, durationMin: number): Record<ReminderKind, Date> {
  return {
    reconfirm_2h: new Date(kickoffAt.getTime() - 2 * 60 * 60_000),
    final_20m: new Date(kickoffAt.getTime() - 20 * 60_000),
    attendance_close: new Date(kickoffAt.getTime() + durationMin * 60_000),
  };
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
      const response = await fetcher(
        `${baseUrl}/v2/publish/${encodeURIComponent(message.destination)}`,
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
      if (!response.ok) throw new Error(`QStash publish failed with ${response.status}`);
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
        throw new Error(`QStash cancellation failed with ${response.status}`);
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
  return createQStashClient({ token, baseUrl: process.env["QSTASH_URL"] });
}

export function qstashCallbackUrl(): string {
  const base = process.env["QSTASH_CALLBACK_BASE_URL"] ?? process.env["BETTER_AUTH_URL"];
  if (!base) throw new Error("QSTASH_CALLBACK_BASE_URL or BETTER_AUTH_URL is required");
  return `${base.replace(/\/$/, "")}/api/webhooks/qstash/reminder`;
}
