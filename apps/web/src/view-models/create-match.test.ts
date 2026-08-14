import { describe, expect, it } from "vitest";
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
    expect(kickoffIso("2026-08-22", "16:00")).toBe("2026-08-22T20:00:00.000Z");
    expect(kickoffIso("2026-08-22", "00:05")).toBe("2026-08-22T04:05:00.000Z");
  });

  it("respects daylight saving — one wall time, two instants", () => {
    // January is EST (UTC-5), July is EDT (UTC-4). A fixed offset gets one of these wrong,
    // and the two-pass conversion is the only reason both come out right.
    expect(kickoffIso("2026-01-15", "16:00")).toBe("2026-01-15T21:00:00.000Z");
    expect(kickoffIso("2026-07-15", "16:00")).toBe("2026-07-15T20:00:00.000Z");
  });

  it("rejects impossible dates and incomplete input", () => {
    expect(kickoffIso("2026-02-30", "16:00")).toBeNull();
    expect(kickoffIso("2026-08-22", "")).toBeNull();
    expect(kickoffIso("", "16:00")).toBeNull();
    expect(kickoffIso("2026-08-22", "24:00")).toBeNull();
    // The mobile field took "4:00 PM"; these inputs are native and always 24-hour, so the
    // 12-hour form is not a format this parser should quietly accept.
    expect(kickoffIso("2026-08-22", "4:00 PM")).toBeNull();
  });

  it("defaults a week out, in the squad's zone", () => {
    expect(defaultKickoffDate(new Date("2026-08-14T12:00:00.000Z"))).toBe("2026-08-21");
    // 03:00Z on the 15th is still the 14th in Detroit, so a browser-local read would land
    // a day late. The default is stated in the same zone the field is labelled with.
    expect(defaultKickoffDate(new Date("2026-08-15T03:00:00.000Z"))).toBe("2026-08-21");
  });

  it("keeps the mobile kickoff default", () => {
    // The date moves because a desk planner is scheduling ahead; the hour does not,
    // because "after classes" is a fact about the squad rather than about the device.
    expect(DEFAULT_KICKOFF_TIME).toBe("16:00");
  });

  it("shows when check-in closes, and stays silent on half-typed input", () => {
    const kickoff = kickoffIso("2026-08-22", "16:00");
    expect(matchEndsLabel(kickoff, "90")).toBe("Ends around 5:30 PM — check-in closes then");
    expect(matchEndsLabel(kickoff, "")).toBeNull();
    expect(matchEndsLabel(kickoff, "0")).toBeNull();
    expect(matchEndsLabel(kickoff, "abc")).toBeNull();
    expect(matchEndsLabel(null, "90")).toBeNull();
  });
});
