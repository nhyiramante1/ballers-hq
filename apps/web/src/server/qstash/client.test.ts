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
      "https://qstash.upstash.io/v2/publish/https%3A%2F%2Fexample.test%2Fapi%2Freminder",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Upstash-Not-Before": "1786730400",
          "Upstash-Deduplication-Id": "match:reconfirm_2h",
        }),
      }),
    );
  });

  it("treats an already-absent message as successfully cancelled", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));
    await expect(createQStashClient({ token: "secret", fetcher }).cancel("msg-1")).resolves.toBeUndefined();
  });
});
