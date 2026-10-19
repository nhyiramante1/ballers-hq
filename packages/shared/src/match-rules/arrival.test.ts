import { describe, expect, it } from "vitest";

import { onMyWayExpiresAt, onMyWayIsPending, playerHasArrived } from "./index";

const here = { checkedInAt: new Date("2026-08-14T20:05:00Z"), attendance: "present" as const };

describe("playerHasArrived", () => {
  it("counts a check-in", () => {
    expect(playerHasArrived(here)).toBe(true);
  });

  /**
   * The bug #273 was partly filed for. A vouch written before #271 set `present` and left the
   * timestamp null, so a filter testing only `checkedInAt` kept asking people the squad had
   * already vouched for where they were, every ten minutes.
   */
  it("counts a vouch that left no timestamp", () => {
    expect(playerHasArrived({ checkedInAt: null, attendance: "present" })).toBe(true);
  });

  it("counts late, which is the attendance of somebody who turned up after kickoff", () => {
    expect(playerHasArrived({ checkedInAt: null, attendance: "late" })).toBe(true);
  });

  it("does not count unknown, and does not count an undone vouch", () => {
    // Undo writes no_show and clears the timestamp, so both halves must agree they are absent
    // or the nudges would not resume for somebody the squad has just un-vouched.
    expect(playerHasArrived({ checkedInAt: null, attendance: "unknown" })).toBe(false);
    expect(playerHasArrived({ checkedInAt: null, attendance: "no_show" })).toBe(false);
  });

  it("treats an absent timestamp field the same as a null one", () => {
    // The contract hands the client a string, the server a Date, and the mock sometimes neither.
    expect(playerHasArrived({ checkedInAt: undefined, attendance: "unknown" })).toBe(false);
  });
});

describe("on my way", () => {
  const saidAt = new Date("2026-08-14T20:10:00Z");

  it("expires the stated number of minutes after it was said", () => {
    expect(onMyWayExpiresAt({ onMyWayAt: saidAt, onMyWayEtaMin: 10 })?.toISOString())
      .toBe("2026-08-14T20:20:00.000Z");
  });

  it("reads an ISO string as readily as a Date", () => {
    expect(onMyWayExpiresAt({ onMyWayAt: saidAt.toISOString(), onMyWayEtaMin: 5 })?.toISOString())
      .toBe("2026-08-14T20:15:00.000Z");
  });

  it("has no expiry when nothing was said", () => {
    expect(onMyWayExpiresAt({ onMyWayAt: null, onMyWayEtaMin: null })).toBeNull();
    expect(onMyWayExpiresAt({})).toBeNull();
  });

  it("ignores half a promise, which the check constraint forbids anyway", () => {
    expect(onMyWayExpiresAt({ onMyWayAt: saidAt, onMyWayEtaMin: null })).toBeNull();
    expect(onMyWayExpiresAt({ onMyWayAt: null, onMyWayEtaMin: 10 })).toBeNull();
  });

  it("is pending until the ETA, and over at it", () => {
    const player = { onMyWayAt: saidAt, onMyWayEtaMin: 10 };
    expect(onMyWayIsPending(player, new Date("2026-08-14T20:19:59Z"))).toBe(true);
    // The boundary is the point: the nudge filter and the match screen must agree on it, or one
    // shows "on my way" while the other has resumed chasing them.
    expect(onMyWayIsPending(player, new Date("2026-08-14T20:20:00Z"))).toBe(false);
    expect(onMyWayIsPending(player, new Date("2026-08-14T20:40:00Z"))).toBe(false);
  });

  it("is not pending when nothing was ever said", () => {
    // The rule is "pauses until the ETA passes", not "was ever answered" — somebody who promised
    // five minutes half an hour ago has stopped answering, and being asked again is the point.
    expect(onMyWayIsPending({}, saidAt)).toBe(false);
  });
});
