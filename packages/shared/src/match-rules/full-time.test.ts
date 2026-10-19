import { describe, expect, it } from "vitest";
import { fullTimeAttribution } from "./index";
const match = { endedAt: "2026-10-18T21:47:00Z", squad: { timezone: "America/New_York" },
  endedBy: { displayName: "Ada", automatic: false } };
describe("Full time attribution", () => {
  it("uses the match timezone and actor, not the device timezone", () => {
    expect(fullTimeAttribution(match)).toBe("Ended by Ada at 5:47 PM");
    expect(fullTimeAttribution({ ...match, squad: { timezone: "UTC" } })).toBe("Ended by Ada at 9:47 PM");
  });
  it("distinguishes automatic and unknown legacy ends", () => {
    expect(fullTimeAttribution({ ...match, endedBy: { displayName: "", automatic: true } })).toBe("Automatically ended at 5:47 PM");
    expect(fullTimeAttribution({ ...match, endedBy: null })).toBe("Full time at 5:47 PM");
    expect(fullTimeAttribution({ ...match, endedAt: null })).toBeNull();
    expect(fullTimeAttribution({ ...match, endedAt: "bad" })).toBeNull();
  });
});
