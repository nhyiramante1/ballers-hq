import { describe, expect, it, vi } from "vitest";
import type { QStashClient } from "./client";
import {
  cancellationResults,
  assertCancellationAllowed,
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
      durationMin: 90,
      destination: "https://example.test/reminder",
    })).rejects.toThrow("QStash unavailable");
    expect(cancel).toHaveBeenCalledWith("first");
  });

  it("publishes all three kinds with independent stable ids", async () => {
    const publish = vi.fn<QStashClient["publish"]>()
      .mockResolvedValueOnce("first").mockResolvedValueOnce("second").mockResolvedValueOnce("third");
    const result = await publishReminderPair({ publish, cancel: vi.fn() }, {
      matchId: "match-1", kickoffAt: new Date("2026-08-14T20:00:00Z"), durationMin: 90,
      destination: "https://x.test",
    });
    expect(result.map((message) => message.kind)).toEqual(["reconfirm_2h", "final_20m", "attendance_close"]);
    expect(publish.mock.calls.map(([call]) => call.deduplicationId)).toEqual([
      "match-1:reconfirm_2h", "match-1:final_20m", "match-1:attendance_close",
    ]);
  });
});

describe("parseReminderBody", () => {
  it("accepts only the three scheduled reminder kinds", () => {
    expect(parseReminderBody('{"matchId":"m","kind":"final_20m"}')).toEqual({ matchId: "m", kind: "final_20m" });
    expect(parseReminderBody('{"matchId":"m","kind":"attendance_close"}'))
      .toEqual({ matchId: "m", kind: "attendance_close" });
    expect(() => parseReminderBody('{"matchId":"m","kind":"cancel"}')).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
    expect(() => parseReminderBody("{")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});

describe("reminderDisposition", () => {
  it("fires only for published matches before kickoff", () => {
    expect(["filling", "locked", "at_risk"].map((status) => reminderDisposition("final_20m", status)))
      .toEqual(["due", "due", "due"]);
    expect(["draft", "live", "completed", "settled", "cancelled"]
      .map((status) => reminderDisposition("final_20m", status)))
      .toEqual(["skipped", "skipped", "skipped", "skipped", "skipped"]);
  });

  it("runs attendance adjudication only after the match window closes", () => {
    expect(["completed", "settled"].map((status) => reminderDisposition("attendance_close", status)))
      .toEqual(["due", "due"]);
    expect(["draft", "filling", "locked", "at_risk", "live", "cancelled"]
      .map((status) => reminderDisposition("attendance_close", status)))
      .toEqual(["skipped", "skipped", "skipped", "skipped", "skipped", "skipped"]);
  });
});

describe("cancellation lifecycle guard", () => {
  it.each(["draft", "live", "completed", "settled"])("rejects cancellation in %s", (status) => {
    expect(() => assertCancellationAllowed(status)).toThrowError(
      expect.objectContaining({ code: "rsvp_closed" }),
    );
  });

  it.each(["filling", "locked", "at_risk"])("allows cancellation in %s", (status) => {
    expect(() => assertCancellationAllowed(status)).not.toThrow();
  });
});

describe("cancellationResults", () => {
  it("produces no event rows when a legacy match has no scheduled message ids", async () => {
    const cancel = vi.fn<QStashClient["cancel"]>();
    await expect(cancellationResults(cancel, [])).resolves.toEqual([]);
    expect(cancel).not.toHaveBeenCalled();
  });
});
