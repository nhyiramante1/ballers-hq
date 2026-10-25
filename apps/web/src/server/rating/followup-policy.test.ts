import { describe, expect, it } from "vitest";
import { ratingFollowupAt, ratingFollowupIsDue } from "./followup-policy";
const close = new Date("2026-10-24T18:00:00Z");
const hour = 3_600_000;
const at = (hours: number) => new Date(close.getTime() + hours * hour);
describe("rating follow-up timing", () => {
  it("uses three hours after attendance close and refuses early deliveries", () => {
    expect(ratingFollowupAt(close, at(16))).toEqual(at(3));
    expect(ratingFollowupIsDue(close, at(16), new Date(at(3).getTime() - 1))).toBe(false);
    expect(ratingFollowupIsDue(close, at(16), at(3))).toBe(true);
  });
  it("skips when the follow-up would be within an hour of the later reminder", () => {
    expect(ratingFollowupAt(close, at(8))).toBeNull();
    expect(ratingFollowupAt(close, new Date(at(8).getTime() + 1))).toEqual(at(3));
    expect(ratingFollowupAt(close, at(7))).toBeNull();
  });
  it("suppresses delayed delivery one hour before the reminder or later", () => {
    expect(ratingFollowupIsDue(close, at(16), new Date(at(11).getTime() - 1))).toBe(true);
    for (const hours of [11, 12, 16, 17]) expect(ratingFollowupIsDue(close, at(16), at(hours))).toBe(false);
  });
});
