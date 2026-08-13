import { describe, expect, it, vi } from "vitest";
import type { QStashClient } from "./client";
import {
  cancellationResults,
  parseReminderBody,
  publishReminderPair,
  reminderDisposition,
} from "./service";

describe("publishReminderPair", () => {
  it("compensates by cancelling the first job if the second publish fails", async () => {
    const publish = vi.fn<QStashClient["publish"]>()
      .mockResolvedValueOnce("first")
      .mockRejectedValueOnce(new Error("QStash unavailable"));
    const cancel = vi.fn<QStashClient["cancel"]>().mockResolvedValue();
    await expect(publishReminderPair({ publish, cancel }, {
      matchId: "match-1",
      kickoffAt: new Date("2026-08-14T20:00:00Z"),
      destination: "https://example.test/reminder",
    })).rejects.toThrow("QStash unavailable");
    expect(cancel).toHaveBeenCalledWith("first");
  });

  it("publishes both kinds with independent stable ids", async () => {
    const publish = vi.fn<QStashClient["publish"]>()
      .mockResolvedValueOnce("first").mockResolvedValueOnce("second");
    const result = await publishReminderPair({ publish, cancel: vi.fn() }, {
      matchId: "match-1", kickoffAt: new Date("2026-08-14T20:00:00Z"), destination: "https://x.test",
    });
    expect(result.map((message) => message.kind)).toEqual(["reconfirm_2h", "final_20m"]);
    expect(publish.mock.calls.map(([call]) => call.deduplicationId)).toEqual([
      "match-1:reconfirm_2h", "match-1:final_20m",
    ]);
  });
});

describe("parseReminderBody", () => {
  it("accepts only the two scheduled reminder kinds", () => {
    expect(parseReminderBody('{"matchId":"m","kind":"final_20m"}')).toEqual({ matchId: "m", kind: "final_20m" });
    expect(() => parseReminderBody('{"matchId":"m","kind":"cancel"}')).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});

describe("reminderDisposition", () => {
  it("skips an orphaned callback after its match has been cancelled", () => {
    expect(reminderDisposition(new Date())).toBe("skipped");
    expect(reminderDisposition(null)).toBe("due");
  });
});

describe("cancellationResults", () => {
  it("produces no event rows when a legacy match has no scheduled message ids", async () => {
    const cancel = vi.fn<QStashClient["cancel"]>();
    await expect(cancellationResults(cancel, [])).resolves.toEqual([]);
    expect(cancel).not.toHaveBeenCalled();
  });
});
