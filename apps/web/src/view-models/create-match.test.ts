import { describe, expect, it } from "vitest";
import { remindersAreSchedulable } from "@campus-ball/shared/reminders";
import {
  DEFAULT_KICKOFF_TIME,
  defaultKickoffDate,
  kickoffIso,
  matchEndsLabel,
} from "./create-match";

describe("create-match view model", () => {
  it("reads the native inputs as squad-local wall time, not UTC", () => {
    // 22 Aug is EDT (UTC-4), so 4:00 PM local is 20:00Z. Treating the fields as UTC would
    // store every match four or five hours wrong, which is the bug the mobile screen was
    // fixed for — a football app that lies about kickoff is worse than no app.
    expect(kickoffIso("2026-08-22", "16:00", "America/Detroit")).toBe("2026-08-22T20:00:00.000Z");
    expect(kickoffIso("2026-08-22", "00:05", "America/Detroit")).toBe("2026-08-22T04:05:00.000Z");
  });

  it("respects daylight saving — one wall time, two instants", () => {
    // January is EST (UTC-5), July is EDT (UTC-4). A fixed offset gets one of these wrong,
    // and the two-pass conversion is the only reason both come out right.
    expect(kickoffIso("2026-01-15", "16:00", "America/Detroit")).toBe("2026-01-15T21:00:00.000Z");
    expect(kickoffIso("2026-07-15", "16:00", "America/Detroit")).toBe("2026-07-15T20:00:00.000Z");
  });

  it("rejects impossible dates and incomplete input", () => {
    expect(kickoffIso("2026-02-30", "16:00", "America/Detroit")).toBeNull();
    expect(kickoffIso("2026-08-22", "", "America/Detroit")).toBeNull();
    expect(kickoffIso("", "16:00", "America/Detroit")).toBeNull();
    expect(kickoffIso("2026-08-22", "24:00", "America/Detroit")).toBeNull();
    // The mobile field took "4:00 PM"; these inputs are native and always 24-hour, so the
    // 12-hour form is not a format this parser should quietly accept.
    expect(kickoffIso("2026-08-22", "4:00 PM", "America/Detroit")).toBeNull();
  });

  it("defaults six days out, in the squad's zone", () => {
    expect(defaultKickoffDate(new Date("2026-08-14T12:00:00.000Z"))).toBe("2026-08-20");
    // 03:00Z on the 15th is still the 14th in Detroit, so a browser-local read would land
    // a day late. The default is stated in the same zone the field is labelled with.
    expect(defaultKickoffDate(new Date("2026-08-15T03:00:00.000Z"))).toBe("2026-08-20");
  });

  /**
   * **The regression test for the incident, and it is a property rather than a date.**
   *
   * This asserted `2026-08-21` — seven days out — and passed for exactly as long as web
   * creation was broken, because it restated the constant it was testing. QStash refuses a
   * delay past seven days and `attendance_close` fires after the final whistle, so the
   * default asked for seven days and ninety minutes and every web creation that accepted
   * it failed.
   *
   * Asserted against `remindersAreSchedulable` so the default cannot drift back past the
   * limit no matter what number somebody writes, and using the longest duration a host can
   * pick rather than the common one — the default must be safe for the worst case it can
   * be combined with, which is the exact interaction the original bug fell through.
   */
  it("never defaults to a date whose reminders cannot be scheduled", () => {
    for (const now of [
      new Date("2026-08-14T12:00:00.000Z"),
      new Date("2026-08-15T03:00:00.000Z"),
      new Date("2026-12-31T23:30:00.000Z"),
    ]) {
      const kickoff = new Date(`${defaultKickoffDate(now)}T20:00:00.000Z`);
      const endsAt = new Date(kickoff.getTime() + 180 * 60_000);
      expect(remindersAreSchedulable(endsAt, now)).toBe(true);
    }
  });

  it("keeps the mobile kickoff default", () => {
    // The date moves because a desk planner is scheduling ahead; the hour does not,
    // because "after classes" is a fact about the squad rather than about the device.
    expect(DEFAULT_KICKOFF_TIME).toBe("16:00");
  });

  it("shows when check-in closes, and stays silent on half-typed input", () => {
    const kickoff = kickoffIso("2026-08-22", "16:00", "America/Detroit");
    expect(matchEndsLabel(kickoff, "90")).toBe("Ends around 5:30 PM — check-in closes then");
    expect(matchEndsLabel(kickoff, "")).toBeNull();
    expect(matchEndsLabel(kickoff, "0")).toBeNull();
    expect(matchEndsLabel(kickoff, "abc")).toBeNull();
    expect(matchEndsLabel(null, "90")).toBeNull();
  });
});
