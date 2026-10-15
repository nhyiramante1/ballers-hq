import { describe, expect, it } from "vitest";

import { dropOutCountsAsNoShow, dropOutCutoff, reminderTimes } from "./index";

const kickoff = new Date("2026-08-14T20:00:00Z");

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
  it("returns all six reminder instants", () => {
    expect(reminderTimes(kickoff, 75)).toEqual({
      no_answer_5h: new Date("2026-08-14T15:00:00Z"),
      no_answer_short_2h: new Date("2026-08-14T18:00:00Z"),
      reconfirm_2h: new Date("2026-08-14T18:00:00Z"),
      final_20m: new Date("2026-08-14T19:40:00Z"),
      checkin_nudge: new Date("2026-08-14T20:10:00Z"),
      attendance_close: new Date("2026-08-14T21:35:00Z"),
    });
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
