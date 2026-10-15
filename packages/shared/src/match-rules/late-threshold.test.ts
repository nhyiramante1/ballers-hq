import { describe, expect, it } from "vitest";
import { checkInAttendance, LATE_AFTER_MS } from "./index";
import { punctualityMinutes, reliabilityBadge, showRate } from "../reliability";

describe("kickoff-minute arrival policy", () => {
  const kickoff = new Date("2026-10-15T20:00:00Z");
  it("defines the owner's threshold once", () => expect(LATE_AFTER_MS).toBe(60_000));
  it.each([[-1, "present"], [0, "present"], [59_000, "present"], [59_999, "present"], [60_000, "late"], [60_001, "late"]] as const)(
    "classifies +%s milliseconds as %s", (offset, expected) => {
      expect(checkInAttendance(kickoff, new Date(kickoff.getTime() + offset))).toBe(expected);
    },
  );
  it("leaves show rate, reliability and timestamp-based punctuality unchanged by repair", () => {
    const checkedInAt = new Date(kickoff.getTime() + 30_000);
    const before = [{ kickoffAt: kickoff, checkedInAt, attendance: "late" as const }];
    const after = [{ kickoffAt: kickoff, checkedInAt, attendance: "present" as const }];
    expect(showRate(after)).toBe(showRate(before));
    expect(punctualityMinutes(after)).toBe(punctualityMinutes(before));
    expect(reliabilityBadge(showRate(after), 4)).toBe(reliabilityBadge(showRate(before), 4));
  });
});
