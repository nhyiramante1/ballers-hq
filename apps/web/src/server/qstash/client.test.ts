import { afterEach, describe, expect, it, vi } from "vitest";
import { createQStashClient, qstashCallbackUrl, qstashClientFromEnv, qstashDemoReseedUrl, reminderTimes } from "./client";

describe("QStash client", () => {
  it('publishes an immediate job without a delay or not-before header', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ messageId: 'immediate-1' })));
    const client = createQStashClient({ token: 'secret', fetcher });
    await client.publish({ destination: 'https://ball.example.com/api/webhooks/qstash/rating-reveal',
      body: '{}', notBefore: new Date('2026-10-20T00:00:00Z'), immediate: true, deduplicationId: 'backfill-attempt' });
    const headers = new Headers(fetcher.mock.calls[0]![1]!.headers);
    expect(headers.has('Upstash-Not-Before')).toBe(false);
    expect(headers.has('Upstash-Delay')).toBe(false);
    expect(headers.get('Upstash-Deduplication-Id')).toBe('backfill-attempt');
  });
  it("calculates all reminders and attendance close from kickoff", () => {
    expect(reminderTimes(new Date("2026-08-14T20:00:00Z"), 75)).toEqual({
      no_answer_5h: new Date("2026-08-14T15:00:00Z"),
      no_answer_short_2h: new Date("2026-08-14T18:00:00Z"),
      reconfirm_2h: new Date("2026-08-14T18:00:00Z"),
      final_20m: new Date("2026-08-14T19:40:00Z"),
      checkin_nudge: new Date("2026-08-14T20:10:00Z"),
      // #273. The arrival series re-exported through the client, so the drift guard this test
      // exists for still covers the whole vocabulary rather than the pre-#273 six.
      arrival_nudge_15: new Date("2026-08-14T20:15:00Z"),
      arrival_nudge_20: new Date("2026-08-14T20:20:00Z"),
      arrival_nudge_30: new Date("2026-08-14T20:30:00Z"),
      arrival_nudge_40: new Date("2026-08-14T20:40:00Z"),
      arrival_nudge_50: new Date("2026-08-14T20:50:00Z"),
      attendance_close: new Date("2026-08-14T21:35:00Z"),
    });
  });

  it("publishes at an absolute UTC timestamp with a stable deduplication id", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ messageId: "msg-1" }), { status: 200 },
    ));
    const client = createQStashClient({ token: "secret", fetcher });
    await expect(client.publish({
      destination: "https://example.test/api/reminder",
      body: "{}",
      notBefore: new Date("2026-08-14T18:00:00Z"),
      deduplicationId: "match_reconfirm_2h",
    })).resolves.toBe("msg-1");
    expect(fetcher).toHaveBeenCalledWith(
      "https://qstash.upstash.io/v2/publish/https://example.test/api/reminder",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Upstash-Not-Before": "1786730400",
          "Upstash-Deduplication-Id": "match_reconfirm_2h",
        }),
      }),
    );
  });

  /**
   * The destination is appended raw, and this is asserted as a property rather than as a
   * literal because the literal is what got it wrong.
   *
   * The assertion above previously read `https%3A%2F%2Fexample.test%2Fapi%2Freminder`. It
   * passed against a mocked fetcher for as long as the implementation encoded the
   * destination, which it did — so the test agreed with the bug instead of catching it,
   * and QStash answered `400` to all three real attempts to call a ball on 2026-08-15.
   * A test written by reading the implementation can only ever confirm the implementation.
   *
   * The property that actually matters is Upstash's documented requirement: the
   * destination must still be prefixed with a valid protocol when it arrives. That is
   * checkable without restating our own string-building, and it is what percent-encoding
   * breaks.
   */
  it("leaves the destination parseable as a URL, which is what QStash requires of it", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ messageId: "msg-1" }), { status: 200 },
    ));
    const destination = "https://example.test/api/reminder";

    await createQStashClient({ token: "secret", fetcher }).publish({
      destination,
      body: "{}",
      notBefore: new Date("2026-08-14T18:00:00Z"),
      deduplicationId: "match_reconfirm_2h",
    });

    const requested = String(fetcher.mock.calls[0]?.[0] ?? "");
    const suffix = requested.slice(requested.indexOf("/v2/publish/") + "/v2/publish/".length);
    expect(suffix).toBe(destination);
    // The specific failure: an encoded destination no longer starts with a protocol, so
    // QStash rejects it before reading anything else.
    expect(suffix.startsWith("https://")).toBe(true);
    expect(suffix).not.toContain("%3A");
    expect(() => new URL(suffix)).not.toThrow();
  });

  /**
   * The reason a rejected publish gives is the whole point of this test.
   *
   * Three production failures on 2026-08-15 threw `QStash publish failed with 400` and
   * nothing else, so every theory about the cause had to be argued from outside the system
   * while QStash was returning its reason in a body we discarded. The status is not a
   * diagnosis; it cannot distinguish a malformed destination from a bad region.
   */
  it("carries QStash's own explanation, and the two values most likely to be wrong", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ error: "destination must be prefixed with a valid protocol" }),
      { status: 400 },
    ));

    await expect(createQStashClient({ token: "secret", fetcher }).publish({
      destination: "ball.example/api/reminder",
      body: "{}",
      notBefore: new Date("2026-08-14T18:00:00Z"),
      deduplicationId: "match_reconfirm_2h",
    })).rejects.toThrow(/destination must be prefixed with a valid protocol/);
  });

  it("never puts the token in a failure message", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("nope", { status: 400 }));

    // The error names the base URL and destination to make a misconfiguration visible.
    // The token is the one value that must never travel with them into a log.
    //
    // Asserted against the caught message rather than through `rejects.toThrow`, because
    // the first version of this test did the latter with an asymmetric matcher and passed
    // even when the token *was* interpolated into the message. Mutation-checking found it.
    // `toThrow` compares a string argument as a substring the message must CONTAIN, so a
    // `not.stringContaining` matcher there asserts approximately nothing.
    const error: unknown = await createQStashClient({ token: "super-secret-token", fetcher }).publish({
      destination: "https://ball.example/api/reminder",
      body: "{}",
      notBefore: new Date("2026-08-14T18:00:00Z"),
      deduplicationId: "match_reconfirm_2h",
    }).then(() => null, (cause: unknown) => cause);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("super-secret-token");
    // Positive control: the message really is populated, so the check above is not passing
    // because there was nothing to search.
    expect((error as Error).message).toContain("https://ball.example/api/reminder");
  });

  it("explains a failed cancellation too, since a silent one leaves live reminders", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("message is locked", { status: 409 }));

    await expect(createQStashClient({ token: "secret", fetcher }).cancel("msg-1"))
      .rejects.toThrow(/message is locked/);
  });

  it("treats an already-absent message as successfully cancelled", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));
    await expect(createQStashClient({ token: "secret", fetcher }).cancel("msg-1")).resolves.toBeUndefined();
  });
});

/**
 * The production-only branches, which had no test of any kind.
 *
 * These are the hardest guards in the repo to trust, because nothing but a deploy
 * exercises them: they read `NODE_ENV` and every local run and every CI run takes the
 * other branch. That is the shape CV-23 went looking for, and this module is where the
 * well was not dry.
 *
 * They are also not hypothetical. The `QSTASH_TOKEN` guard exists *because* of a
 * production incident on 2026-08-15 — the variable was unset, `create` committed two
 * match rows, the config assertion threw on the next line, and the host was told creation
 * had failed while both matches sat in the database. A guard written in response to a real
 * incident and then never asserted is the vacuous-test problem with worse consequences.
 *
 * Every variable is stubbed explicitly rather than relying on the ambient environment, so
 * these say the same thing on a machine with a populated `.env.local` as on a bare one.
 */
describe("qstashClientFromEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const stub = (vars: Record<string, string>) => {
    for (const name of ["QSTASH_TOKEN", "QSTASH_URL", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"]) {
      vi.stubEnv(name, vars[name] ?? "");
    }
  };

  const PRODUCTION = {
    QSTASH_TOKEN: "token",
    QSTASH_URL: "https://us1-example.upstash.io",
    QSTASH_CURRENT_SIGNING_KEY: "sig-current",
    QSTASH_NEXT_SIGNING_KEY: "sig-next",
  };

  it("refuses to start production without a token, rather than silently not scheduling", () => {
    vi.stubEnv("NODE_ENV", "production");
    stub({ ...PRODUCTION, QSTASH_TOKEN: "" });

    expect(() => qstashClientFromEnv()).toThrowError(/QSTASH_TOKEN is required in production/);
  });

  it("refuses production without the signing keys the webhook verifies against", () => {
    vi.stubEnv("NODE_ENV", "production");
    stub({ ...PRODUCTION, QSTASH_NEXT_SIGNING_KEY: "" });

    expect(() => qstashClientFromEnv()).toThrowError(/SIGNING_KEY.* required in production/);
  });

  /**
   * The inverse of the guard that was here. It required `QSTASH_URL` in production and took
   * match creation down, because the variable is not set on Vercel and the default host
   * routes correctly anyway. Production must start *without* it.
   */
  it("does not require a region URL, which is not set in production and is not needed", () => {
    vi.stubEnv("NODE_ENV", "production");
    stub({ ...PRODUCTION, QSTASH_URL: "" });

    expect(qstashClientFromEnv()).not.toBeNull();
  });

  it("builds a client when production is fully configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    stub(PRODUCTION);

    expect(qstashClientFromEnv()).not.toBeNull();
  });

  /**
   * The other side of the same branch, and the reason the guards above are conditional:
   * a developer without QStash credentials gets a working app with no reminders, not a
   * crash on the create screen.
   */
  it("returns no client outside production instead of throwing", () => {
    vi.stubEnv("NODE_ENV", "development");
    stub({});

    expect(qstashClientFromEnv()).toBeNull();
  });

  it("does not demand the production-only variables outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    stub({ QSTASH_TOKEN: "token" });

    expect(qstashClientFromEnv()).not.toBeNull();
  });
});

describe("createSchedule / listSchedules", () => {
  /**
   * The destination is appended **raw**, and this is the assertion that says so.
   *
   * `publish` percent-encoded it once and every publish 400'd, because QStash requires a
   * destination "prefixed with a valid protocol" and `https%3A%2F%2F` fails that check
   * first. The schedules endpoint takes the destination in the path the same way, so it
   * would fail the same way — and this is a job that fires unattended, where a 400 is a
   * landing page quietly staying broken rather than somebody watching a request fail.
   */
  it("posts to the schedules endpoint with the cron header and an unencoded destination", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ scheduleId: "scd_1" }), { status: 200 },
    ));

    await expect(createQStashClient({ token: "secret", fetcher }).createSchedule({
      destination: "https://ball.example/api/webhooks/qstash/demo-reseed",
      body: "{}",
      cron: "CRON_TZ=America/Detroit 0 18 * * *",
    })).resolves.toBe("scd_1");

    expect(fetcher).toHaveBeenCalledWith(
      "https://qstash.upstash.io/v2/schedules/https://ball.example/api/webhooks/qstash/demo-reseed",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Upstash-Cron": "CRON_TZ=America/Detroit 0 18 * * *",
        }),
      }),
    );
  });

  it("explains a rejected schedule with the body rather than the status alone", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("invalid cron expression", { status: 400 }),
    );

    await expect(createQStashClient({ token: "secret", fetcher }).createSchedule({
      destination: "https://ball.example/x", body: "{}", cron: "not a cron",
    })).rejects.toThrow(/invalid cron expression/);
  });

  it("refuses a success response that carries no schedule id", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 200 }));

    await expect(createQStashClient({ token: "secret", fetcher }).createSchedule({
      destination: "https://ball.example/x", body: "{}", cron: "0 18 * * *",
    })).rejects.toThrow(/no schedule id/);
  });

  /**
   * The listing carries a dozen operational fields we do not use. Reading defensively
   * matters because the only consumer decides whether to *create another schedule* — a
   * malformed entry silently treated as a match would leave the reseed unregistered, and
   * one treated as garbage would register a duplicate that rolls the demo twice a day.
   */
  it("keeps well-formed schedules and drops entries missing the fields it matches on", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([
      { scheduleId: "scd_1", cron: "0 18 * * *", destination: "https://ball.example/a", isPaused: false },
      { scheduleId: "scd_2", cron: "0 9 * * *" },
      "not an object",
    ]), { status: 200 }));

    await expect(createQStashClient({ token: "secret", fetcher }).listSchedules()).resolves.toEqual([
      { scheduleId: "scd_1", cron: "0 18 * * *", destination: "https://ball.example/a" },
    ]);
  });
});

describe("qstashDemoReseedUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shares a base with the reminder callback rather than keeping its own", () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "");
    vi.stubEnv("BETTER_AUTH_URL", "https://ball.example/");

    expect(qstashDemoReseedUrl()).toBe("https://ball.example/api/webhooks/qstash/demo-reseed");
    expect(qstashCallbackUrl()).toBe("https://ball.example/api/webhooks/qstash/reminder");
  });
});

describe("qstashCallbackUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("falls back to the auth URL and strips a trailing slash before appending the path", () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "");
    vi.stubEnv("BETTER_AUTH_URL", "https://ball.example/");

    expect(qstashCallbackUrl()).toBe("https://ball.example/api/webhooks/qstash/reminder");
  });

  it("prefers an explicit callback base over the auth URL", () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "https://callbacks.example");
    vi.stubEnv("BETTER_AUTH_URL", "https://ball.example");

    expect(qstashCallbackUrl()).toBe("https://callbacks.example/api/webhooks/qstash/reminder");
  });

  /**
   * Named because the alternative is worse than a crash: a destination built from
   * `undefined` is a string QStash rejects with a 400 that says nothing about which
   * variable was missing — the exact diagnostic failure CV-26 spent an evening on.
   */
  it("says which variables are missing rather than publishing to an undefined host", () => {
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "");
    vi.stubEnv("BETTER_AUTH_URL", "");

    expect(() => qstashCallbackUrl()).toThrowError(/QSTASH_CALLBACK_BASE_URL or BETTER_AUTH_URL/);
  });
});
