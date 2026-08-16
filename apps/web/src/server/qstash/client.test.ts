import { describe, expect, it, vi } from "vitest";
import { createQStashClient, reminderTimes } from "./client";

describe("QStash client", () => {
  it("calculates the two reminders and attendance close from kickoff", () => {
    expect(reminderTimes(new Date("2026-08-14T20:00:00Z"), 75)).toEqual({
      reconfirm_2h: new Date("2026-08-14T18:00:00Z"),
      final_20m: new Date("2026-08-14T19:40:00Z"),
      attendance_close: new Date("2026-08-14T21:15:00Z"),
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
      deduplicationId: "match:reconfirm_2h",
    })).resolves.toBe("msg-1");
    expect(fetcher).toHaveBeenCalledWith(
      "https://qstash.upstash.io/v2/publish/https://example.test/api/reminder",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Upstash-Not-Before": "1786730400",
          "Upstash-Deduplication-Id": "match:reconfirm_2h",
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
      deduplicationId: "match:reconfirm_2h",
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

  it("treats an already-absent message as successfully cancelled", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));
    await expect(createQStashClient({ token: "secret", fetcher }).cancel("msg-1")).resolves.toBeUndefined();
  });
});
