import { describe, expect, it } from "vitest";
import { assertCreateTiming, assertPublishAllowed } from "./service";

const now = new Date("2026-08-15T18:00:00.000Z");
const future = new Date("2026-08-15T20:00:00.000Z");

describe("match creation timing", () => {
  it("accepts a future kickoff", () => {
    expect(() => assertCreateTiming(future, now, 90)).not.toThrow();
  });

  it.each([now, new Date(now.getTime() - 1)])("rejects a kickoff at or before now", (kickoffAt) => {
    expect(() => assertCreateTiming(kickoffAt, now, 90)).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  /**
   * **The case that returned a 500 in production rather than a message.**
   *
   * QStash refuses to hold a message beyond seven days — `412 quota maxDelay exceeded,
   * current limit: 604800` — and `attendance_close` is scheduled at kickoff *plus the
   * duration*. So a kickoff exactly seven days out asks for seven days and ninety minutes,
   * and the web form defaulted to exactly seven days: the default path was the failing path.
   *
   * Asserted against the **end**, not the kickoff. A guard written against kickoff alone
   * would admit exactly this match, which is the original bug with a smaller number — so
   * the boundary cases below are a kickoff that is itself inside the window while its
   * closing job is not.
   */
  const sevenDays = 604_800 * 1000;

  it("rejects a match whose kickoff fits but whose end does not", () => {
    const kickoffAt = new Date(now.getTime() + sevenDays - 60_000);
    expect(() => assertCreateTiming(kickoffAt, now, 90)).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("accepts a match whose attendance grace closes exactly on the limit", () => {
    const kickoffAt = new Date(now.getTime() + sevenDays - 110 * 60_000);
    expect(() => assertCreateTiming(kickoffAt, now, 90)).not.toThrow();
  });

  it("rejects one minute past the limit", () => {
    const kickoffAt = new Date(now.getTime() + sevenDays - 110 * 60_000 + 60_000);
    expect(() => assertCreateTiming(kickoffAt, now, 90)).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("names a date the caller can act on rather than only refusing", () => {
    const kickoffAt = new Date(now.getTime() + sevenDays);
    expect(() => assertCreateTiming(kickoffAt, now, 90)).toThrowError(/before 2026-08-22/);
  });

  /**
   * A longer match is refused earlier, which is the whole reason duration is a parameter.
   */
  it("refuses a longer match sooner, because its closing job is later", () => {
    const kickoffAt = new Date(now.getTime() + sevenDays - 60 * 60_000);
    expect(() => assertCreateTiming(kickoffAt, now, 30)).not.toThrow();
    expect(() => assertCreateTiming(kickoffAt, now, 120)).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});

describe("match publication", () => {
  it("allows the host to publish a future draft", () => {
    expect(assertPublishAllowed({ isHost: true, status: "draft", kickoffAt: future, now })).toBe("publish");
  });

  it("is idempotent for an already-published match", () => {
    expect(assertPublishAllowed({ isHost: true, status: "filling", kickoffAt: future, now }))
      .toBe("already_published");
  });

  it("hides a draft from non-hosts", () => {
    expect(() => assertPublishAllowed({ isHost: false, status: "draft", kickoffAt: future, now }))
      .toThrowError(expect.objectContaining({ code: "not_found" }));
  });

  it("rejects publication at kickoff", () => {
    expect(() => assertPublishAllowed({ isHost: true, status: "draft", kickoffAt: now, now }))
      .toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
  });
});
