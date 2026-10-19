import { describe, expect, it, vi } from "vitest";
import { REMINDER_KINDS, type QStashClient } from "./client";
import {
  cancellationResults,
  assertCancellationAllowed,
  parseReminderBody,
  publishReminderPair,
  reminderDeduplicationId,
  reminderDisposition,
  unansweredReminderSchedule,
} from "./service";

describe("unansweredReminderSchedule", () => {
  const kickoff = new Date("2026-10-12T20:00:00.000Z");

  it("adds a catch-up ask 45 minutes after a call made 3h51 before kickoff", () => {
    expect(unansweredReminderSchedule(kickoff, new Date("2026-10-12T16:09:00.000Z"))).toEqual([
      { kind: "no_answer_5h", at: new Date("2026-10-12T16:54:00.000Z") },
      { kind: "no_answer_short_2h", at: new Date("2026-10-12T18:00:00.000Z") },
    ]);
  });

  it("keeps the settled schedule for a call made six hours before kickoff", () => {
    expect(unansweredReminderSchedule(kickoff, new Date("2026-10-12T14:00:00.000Z"))).toEqual([
      { kind: "no_answer_5h", at: new Date("2026-10-12T15:00:00.000Z") },
      { kind: "no_answer_short_2h", at: new Date("2026-10-12T18:00:00.000Z") },
    ]);
  });

  it("schedules no unanswered ask when a match is called thirty minutes before kickoff", () => {
    expect(unansweredReminderSchedule(kickoff, new Date("2026-10-12T19:30:00.000Z"))).toEqual([]);
  });

  it("collapses the one-hour and call-plus-45 candidates when they are too close", () => {
    expect(unansweredReminderSchedule(kickoff, new Date("2026-10-12T18:30:00.000Z"))).toEqual([
      { kind: "no_answer_5h", at: new Date("2026-10-12T19:00:00.000Z") },
    ]);
  });
});

/**
 * The deduplication id, which QStash refused for a whole evening.
 *
 * `${matchId}:${kind}` came back `400 {"error":"DeduplicationId cannot contain ':'"}`, so
 * every attempt to call a ball in production on 2026-08-15 failed on one character. Nothing
 * tested this value's *shape* — the client tests passed it through a mocked fetcher, which
 * accepts anything, and the only real service that would object had never been reachable.
 */
describe("reminderDeduplicationId", () => {
  const matchId = "0a3d5c9e-1f2b-4c3d-8e4f-5a6b7c8d9e0f";

  it("contains no colon, which is the character QStash rejects", () => {
    expect(reminderDeduplicationId(matchId, "reconfirm_2h")).not.toContain(":");
  });

  /**
   * Deliberately stricter than the one rule we were told. QStash named `:` because that is
   * what we sent; it did not publish the full accepted set. An allowlist fails on the next
   * separator someone reaches for rather than on the next production deploy, and the cost
   * of being too strict here is nil — this id is ours to choose.
   */
  it.each([
    "no_answer_5h", "no_answer_short_2h", "reconfirm_2h", "final_20m",
    "checkin_nudge", "attendance_close",
  ] as const)(
    "uses only characters safe in a QStash header for %s",
    (kind) => {
      expect(reminderDeduplicationId(matchId, kind)).toMatch(/^[A-Za-z0-9_-]+$/);
    },
  );

  it("is deterministic, so a retried create collapses instead of double-scheduling", () => {
    // The whole purpose of the id. A duplicated T-20m reminder is the failure people notice.
    expect(reminderDeduplicationId(matchId, "final_20m"))
      .toBe(reminderDeduplicationId(matchId, "final_20m"));
  });

  it("distinguishes the six reminders of one match, and two matches' same reminder", () => {
    const other = "1b4e6d0f-2a3c-4d5e-9f60-6b7c8d9e0f1a";
    const ids = new Set([
      reminderDeduplicationId(matchId, "reconfirm_2h"),
      reminderDeduplicationId(matchId, "no_answer_5h"),
      reminderDeduplicationId(matchId, "no_answer_short_2h"),
      reminderDeduplicationId(matchId, "final_20m"),
      reminderDeduplicationId(matchId, "checkin_nudge"),
      reminderDeduplicationId(matchId, "attendance_close"),
      reminderDeduplicationId(other, "reconfirm_2h"),
    ]);
    // Collapsing any of these would silently drop a reminder that is due.
    expect(ids.size).toBe(7);
  });
});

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
      now: new Date("2026-08-14T14:00:00Z"),
    })).rejects.toThrow("QStash unavailable");
    expect(cancel).toHaveBeenCalledWith("first");
  });

  it("publishes every kind with independent stable ids", async () => {
    // Was "all six" and six mocked resolutions. #273 adds five arrival nudges, so the mock
    // returns a generated id per call instead of a fixed ladder — a ladder would silently
    // hand `undefined` to calls past its end the next time the schedule grows.
    let published = 0;
    const publish = vi.fn<QStashClient["publish"]>()
      .mockImplementation(async () => `message-${published += 1}`);
    const result = await publishReminderPair({ publish, cancel: vi.fn() }, {
      matchId: "match-1", kickoffAt: new Date("2026-08-14T20:00:00Z"), durationMin: 90,
      destination: "https://x.test",
      now: new Date("2026-08-14T14:00:00Z"),
    });
    expect(result.map((message) => message.kind)).toEqual([
      "no_answer_5h", "no_answer_short_2h",
      "reconfirm_2h", "final_20m",
      "checkin_nudge", "arrival_nudge_15", "arrival_nudge_20",
      "arrival_nudge_30", "arrival_nudge_40", "arrival_nudge_50",
      "attendance_close",
    ]);
    // Tied to the rule rather than restating the format. This assertion previously spelled
    // out `match-1:reconfirm_2h` and friends, which pinned the colon QStash rejects — so it
    // held the bug in place and would have had to be edited to fix it. What matters here is
    // that the caller uses the shared id, not what the shared id looks like; its shape is
    // tested once, in `reminderDeduplicationId`.
    expect(publish.mock.calls.map(([call]) => call.deduplicationId)).toEqual([
      reminderDeduplicationId("match-1", "no_answer_5h"),
      reminderDeduplicationId("match-1", "no_answer_short_2h"),
      reminderDeduplicationId("match-1", "reconfirm_2h"),
      reminderDeduplicationId("match-1", "final_20m"),
      reminderDeduplicationId("match-1", "checkin_nudge"),
      reminderDeduplicationId("match-1", "arrival_nudge_15"),
      reminderDeduplicationId("match-1", "arrival_nudge_20"),
      reminderDeduplicationId("match-1", "arrival_nudge_30"),
      reminderDeduplicationId("match-1", "arrival_nudge_40"),
      reminderDeduplicationId("match-1", "arrival_nudge_50"),
      reminderDeduplicationId("match-1", "attendance_close"),
    ]);
    // The invariant the series depends on: eleven messages, eleven distinct ids. One shared id
    // would have QStash collapse two nudges into one and the asking would quietly stop.
    const ids = publish.mock.calls.map(([call]) => call.deduplicationId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(publish.mock.calls.map(([call]) => JSON.parse(call.body))).toEqual([
      { matchId: "match-1", kind: "no_answer_5h", scheduledFor: "2026-08-14T15:00:00.000Z" },
      { matchId: "match-1", kind: "no_answer_short_2h", scheduledFor: "2026-08-14T18:00:00.000Z" },
      { matchId: "match-1", kind: "reconfirm_2h", scheduledFor: "2026-08-14T18:00:00.000Z" },
      { matchId: "match-1", kind: "final_20m", scheduledFor: "2026-08-14T19:40:00.000Z" },
      { matchId: "match-1", kind: "checkin_nudge", scheduledFor: "2026-08-14T20:10:00.000Z" },
      { matchId: "match-1", kind: "arrival_nudge_15", scheduledFor: "2026-08-14T20:15:00.000Z" },
      { matchId: "match-1", kind: "arrival_nudge_20", scheduledFor: "2026-08-14T20:20:00.000Z" },
      { matchId: "match-1", kind: "arrival_nudge_30", scheduledFor: "2026-08-14T20:30:00.000Z" },
      { matchId: "match-1", kind: "arrival_nudge_40", scheduledFor: "2026-08-14T20:40:00.000Z" },
      { matchId: "match-1", kind: "arrival_nudge_50", scheduledFor: "2026-08-14T20:50:00.000Z" },
      { matchId: "match-1", kind: "attendance_close", scheduledFor: "2026-08-14T21:50:00.000Z" },
    ]);
  });

  it("publishes the one-hour late-call ask when the two-hour schedule is already past", async () => {
    const publish = vi.fn<QStashClient["publish"]>().mockResolvedValue("message");
    const result = await publishReminderPair({ publish, cancel: vi.fn() }, {
      matchId: "match-late",
      kickoffAt: new Date("2026-08-14T20:00:00Z"),
      durationMin: 90,
      destination: "https://x.test",
      now: new Date("2026-08-14T18:30:00Z"),
    });

    expect(result.map((message) => message.kind)).toEqual([
      "no_answer_5h", "reconfirm_2h", "final_20m",
      "checkin_nudge", "arrival_nudge_15", "arrival_nudge_20",
      "arrival_nudge_30", "arrival_nudge_40", "arrival_nudge_50",
      "attendance_close",
    ]);
    expect(result[0]?.notBefore).toBe("2026-08-14T19:00:00.000Z");
    // A late call still gets the full arrival series: it is anchored to kickoff, not to when
    // the ball was called, so calling at 18:30 for a 20:00 kickoff loses none of the asking.
    expect(result.filter((message) => message.kind.startsWith("arrival_nudge")).length).toBe(5);
  });
});

describe("parseReminderBody", () => {
  /**
   * **Every kind the scheduler can publish must be a kind this accepts, and that is now
   * asserted from the vocabulary rather than from a list someone has to remember to extend.**
   *
   * The previous version named six literals. That was the whole of `ReminderKind` at the time,
   * so it looked exhaustive and was only right by coincidence: #273's five arrival nudges were
   * published by `publishReminderPair`, delivered by QStash, and would have been refused here
   * as an invalid payload — a reminder that fires and is then thrown away, with nothing failing
   * except the squad not being asked.
   */
  it("accepts every kind the scheduler can publish, and nothing else", () => {
    for (const kind of REMINDER_KINDS) {
      expect(parseReminderBody(`{"matchId":"m","kind":"${kind}"}`)).toEqual({ matchId: "m", kind });
    }
    expect(() => parseReminderBody('{"matchId":"m","kind":"cancel"}')).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
    expect(() => parseReminderBody("{")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("canonicalizes a schedule identity while accepting legacy jobs without one", () => {
    expect(parseReminderBody(
      '{"matchId":"m","kind":"final_20m","scheduledFor":"2026-08-14T15:40:00-04:00"}',
    )).toEqual({
      matchId: "m",
      kind: "final_20m",
      scheduledFor: "2026-08-14T19:40:00.000Z",
    });
    expect(parseReminderBody('{"matchId":"m","kind":"final_20m"}'))
      .toEqual({ matchId: "m", kind: "final_20m" });
    expect(() => parseReminderBody(
      '{"matchId":"m","kind":"final_20m","scheduledFor":"tomorrow-ish"}',
    )).toThrowError(expect.objectContaining({ code: "validation_failed" }));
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

  it("sends the check-in nudge only while the match is live", () => {
    expect(reminderDisposition("checkin_nudge", "live")).toBe("due");
    expect(["draft", "filling", "locked", "at_risk", "completed", "settled", "cancelled"]
      .map((status) => reminderDisposition("checkin_nudge", status)))
      .toEqual(Array(7).fill("skipped"));
  });

  it("sends the short unanswered nudge only while the match is below its lock", () => {
    expect(["filling", "at_risk"].map((status) =>
      reminderDisposition("no_answer_short_2h", status))).toEqual(["due", "due"]);
    expect(["draft", "locked", "live", "completed", "settled", "cancelled"].map((status) =>
      reminderDisposition("no_answer_short_2h", status))).toEqual(Array(6).fill("skipped"));
  });

  /**
   * QStash releases a past `notBefore` immediately. A match created after kickoff can therefore
   * deliver the 2h, 20m and +10m messages together. Their stable ids are intentionally distinct,
   * so the delivery disposition — not deduplication — must leave exactly one check-in push due.
   */
  it("releases only one check-in push when past schedules arrive after kickoff", () => {
    const immediatelyReleased = ["reconfirm_2h", "final_20m", "checkin_nudge"] as const;

    expect(immediatelyReleased.filter((kind) => reminderDisposition(kind, "live") === "due"))
      .toEqual(["checkin_nudge"]);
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
