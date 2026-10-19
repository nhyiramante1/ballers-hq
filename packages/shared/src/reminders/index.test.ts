import { describe, expect, it } from "vitest";

import {
  ARRIVAL_NUDGE_SERIES,
  REMINDER_KINDS,
  arrivalNudgeBody,
  arrivalNudgeMinutes,
  arrivalNudgePoolCoversSeries,
  arrivalNudgeSchedule,
  dropOutCountsAsNoShow,
  dropOutCutoff,
  isArrivalNudge,
  reminderTimes,
} from "./index";

const kickoff = new Date("2026-08-14T20:00:00Z");

describe("the arrival nudge series", () => {
  it("fires at kickoff +10, +15, +20, +30, +40 and +50", () => {
    // The owner set these minutes. Asserted as times rather than as the offset table, so a
    // change to the arithmetic fails here and not only in the table it was copied from.
    expect(arrivalNudgeSchedule(kickoff).map((entry) => entry.at.toISOString())).toEqual([
      "2026-08-14T20:10:00.000Z",
      "2026-08-14T20:15:00.000Z",
      "2026-08-14T20:20:00.000Z",
      "2026-08-14T20:30:00.000Z",
      "2026-08-14T20:40:00.000Z",
      "2026-08-14T20:50:00.000Z",
    ]);
  });

  it("stops at +50 rather than running to full time", () => {
    const last = arrivalNudgeSchedule(kickoff).at(-1)!;
    expect(last.at.getTime() - kickoff.getTime()).toBe(50 * 60_000);
  });

  /**
   * **The dedup invariant, and the reason the series is six kinds instead of one.**
   * `reminderDeduplicationId` is `${matchId}_${kind}`, so two nudges sharing a kind would
   * collapse into one message in QStash and the squad would simply stop being asked.
   */
  it("gives every nudge its own kind", () => {
    const kinds = ARRIVAL_NUDGE_SERIES.map((entry) => entry.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it("keeps the live checkin_nudge name for the +10", () => {
    // Renaming it would orphan the dedup ids of matches with messages already in flight.
    expect(ARRIVAL_NUDGE_SERIES[0]).toEqual({ kind: "checkin_nudge", minutesAfterKickoff: 10 });
    expect(reminderTimes(kickoff, 90).checkin_nudge.toISOString()).toBe("2026-08-14T20:10:00.000Z");
  });

  it("puts every nudge in reminderTimes, so the Record stays exhaustive", () => {
    const times = reminderTimes(kickoff, 90);
    for (const entry of ARRIVAL_NUDGE_SERIES) {
      expect(times[entry.kind].toISOString()).toBe(
        new Date(kickoff.getTime() + entry.minutesAfterKickoff * 60_000).toISOString(),
      );
    }
  });

  it("recognises its own kinds and nothing else", () => {
    expect(ARRIVAL_NUDGE_SERIES.every((entry) => isArrivalNudge(entry.kind))).toBe(true);
    for (const other of ["reconfirm_2h", "final_20m", "attendance_close", "no_answer_5h"] as const) {
      expect(isArrivalNudge(other)).toBe(false);
    }
  });

  it("reports the scheduled offset, not the delivery time", () => {
    // QStash promises not-before, not punctuality. A retried message must not claim a
    // lateness its own schedule contradicts.
    expect(arrivalNudgeMinutes("arrival_nudge_30")).toBe(30);
    expect(arrivalNudgeMinutes("checkin_nudge")).toBe(10);
  });
});

describe("arrival nudge copy", () => {
  const ctx = { waiting: 7, minutes: 20, venueName: "Phi Chi Field" };

  it("never repeats a line within one match", () => {
    // The owner asked for no repeats per player. Indexing the pool by the nudge's position in
    // the series is what buys that without storing per-player history anywhere.
    const bodies = ARRIVAL_NUDGE_SERIES.map((entry) => arrivalNudgeBody(entry.kind, ctx));
    expect(new Set(bodies).size).toBe(bodies.length);
  });

  it("keeps the pool at least as long as the series", () => {
    // Without this, adding a seventh nudge would silently start repeating the last line.
    expect(arrivalNudgePoolCoversSeries()).toBe(true);
  });

  it("asks a question every time, because each one carries answer buttons", () => {
    for (const entry of ARRIVAL_NUDGE_SERIES) {
      expect(arrivalNudgeBody(entry.kind, ctx).trimEnd().endsWith("?")).toBe(true);
    }
  });

  it("uses the venue and the real counts it is given", () => {
    const bodies = ARRIVAL_NUDGE_SERIES.map((entry) => arrivalNudgeBody(entry.kind, ctx));
    expect(bodies.some((body) => body.includes("Phi Chi Field"))).toBe(true);
    expect(bodies.some((body) => body.includes("7"))).toBe(true);
    expect(bodies.some((body) => body.includes("20 minutes"))).toBe(true);
    expect(bodies.every((body) => !body.includes("{"))).toBe(true);
  });
});

describe("dropOutCutoff", () => {
  it("is two hours before kickoff", () => {
    expect(dropOutCutoff(kickoff).toISOString()).toBe("2026-08-14T18:00:00.000Z");
  });

  it("does not move with the match duration", () => {
    // Anchored to the start, not the end: a three-hour match must not buy a later deadline.
    expect(reminderTimes(kickoff, 90).reconfirm_2h).toEqual(reminderTimes(kickoff, 180).reconfirm_2h);
  });
});

describe("reminderTimes", () => {
  it("returns an instant for every kind in the vocabulary", () => {
    // Was "all six". #273 took it to eleven, and the assertion is now written against
    // REMINDER_KINDS so the next addition fails here with a missing key rather than passing
    // because a hand-written object happened to be checked with toEqual.
    expect(reminderTimes(kickoff, 75)).toEqual({
      no_answer_5h: new Date("2026-08-14T15:00:00Z"),
      no_answer_short_2h: new Date("2026-08-14T18:00:00Z"),
      reconfirm_2h: new Date("2026-08-14T18:00:00Z"),
      final_20m: new Date("2026-08-14T19:40:00Z"),
      checkin_nudge: new Date("2026-08-14T20:10:00Z"),
      arrival_nudge_15: new Date("2026-08-14T20:15:00Z"),
      arrival_nudge_20: new Date("2026-08-14T20:20:00Z"),
      arrival_nudge_30: new Date("2026-08-14T20:30:00Z"),
      arrival_nudge_40: new Date("2026-08-14T20:40:00Z"),
      arrival_nudge_50: new Date("2026-08-14T20:50:00Z"),
      attendance_close: new Date("2026-08-14T21:35:00Z"),
    });
    expect(Object.keys(reminderTimes(kickoff, 75)).sort()).toEqual([...REMINDER_KINDS].sort());
  });

  it("derives reconfirm_2h from dropOutCutoff rather than repeating the arithmetic", () => {
    // The whole reason this module exists. If someone reintroduces a literal `- 2h` here,
    // this still passes — so it is paired with the drift guard in the qstash client test.
    expect(reminderTimes(kickoff, 90).reconfirm_2h).toEqual(dropOutCutoff(kickoff));
  });
});

describe("dropOutCountsAsNoShow", () => {
  it("is free before the cutoff", () => {
    expect(dropOutCountsAsNoShow(kickoff, new Date("2026-08-14T17:59:59Z"))).toBe(false);
  });

  it("counts at the cutoff exactly", () => {
    // The boundary is the point. CB-6 marks a drop-out "at or after" the cutoff, and a
    // test covering only each side would pass against a strictly-greater comparison.
    expect(dropOutCountsAsNoShow(kickoff, dropOutCutoff(kickoff))).toBe(true);
  });

  it("counts after the cutoff", () => {
    expect(dropOutCountsAsNoShow(kickoff, new Date("2026-08-14T19:30:00Z"))).toBe(true);
  });

  it("still counts after kickoff has passed", () => {
    // Dropping out stays possible right until the match ends; it just is not free.
    expect(dropOutCountsAsNoShow(kickoff, new Date("2026-08-14T20:45:00Z"))).toBe(true);
  });
});
