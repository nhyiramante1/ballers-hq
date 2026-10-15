import { describe, expect, it } from "vitest";
import { decideCheckIn, distanceMetres } from "./check-in";

const kickoffAt = new Date("2026-08-15T20:00:00.000Z");
const phiChi = {
  lat: 42.928627,
  lng: -85.58033,
  checkinRadiusM: 120,
};

function decide(overrides: Partial<Parameters<typeof decideCheckIn>[0]> = {}) {
  return decideCheckIn({
    now: kickoffAt,
    kickoffAt,
    durationMin: 90,
    submitted: { lat: phiChi.lat, lng: phiChi.lng, accuracyM: 8 },
    venue: phiChi,
    ...overrides,
  });
}

describe("check-in rules", () => {
  it("accepts a late arrival at end plus 19 minutes", () => {
    expect(decide({ now: new Date(kickoffAt.getTime() + 109 * 60_000) }).attendance).toBe("late");
  });
  it("opens exactly 30 minutes before kickoff and remains open until the match end", () => {
    expect(decide({ now: new Date(kickoffAt.getTime() - 30 * 60_000) }).attendance).toBe("present");
    expect(decide({ now: new Date(kickoffAt.getTime() + 90 * 60_000 - 1) }).attendance).toBe("late");
  });

  it.each([
    ["before opening", new Date(kickoffAt.getTime() - 30 * 60_000 - 1)],
    ["at grace close", new Date(kickoffAt.getTime() + 110 * 60_000)],
    ["after grace close", new Date(kickoffAt.getTime() + 110 * 60_000 + 1)],
  ])("refuses check-in %s", (_label, now) => {
    expect(() => decide({ now })).toThrowError(
      expect.objectContaining({ code: "outside_checkin_window" }),
    );
  });

  it.each([[0, "present"], [1, "present"], [59_000, "present"], [59_999, "present"],
    [60_000, "late"], [60_001, "late"]] as const)("classifies kickoff + %s ms as %s", (offset, expected) => {
    expect(decide({ now: new Date(kickoffAt.getTime() + offset) }).attendance).toBe(expected);
  });

  it("uses the venue's own radius rather than a global default", () => {
    // Roughly 150 m north: outside either Calvin field's 120 m circle, but inside
    // Grandville's deliberate 220 m multi-field circle.
    const submitted = { lat: phiChi.lat + 0.00135, lng: phiChi.lng, accuracyM: 8 };
    const distance = distanceMetres(submitted, phiChi);
    expect(distance).toBeGreaterThan(120);
    expect(distance).toBeLessThan(220);
    expect(() => decide({ submitted })).toThrowError(
      expect.objectContaining({ code: "outside_checkin_radius" }),
    );
    expect(decide({
      submitted,
      venue: { ...phiChi, checkinRadiusM: 220 },
    }).distanceM).toBeCloseTo(distance);
  });

  it("accepts a position exactly at the venue pin", () => {
    expect(decide().distanceM).toBe(0);
    expect(decide().verificationSkipped).toBe(false);
  });

  it.each([
    ["missing", null],
    ["broader than the venue radius", phiChi.checkinRadiusM + 1],
  ])("refuses a %s accuracy fix when geofence verification is active", (_label, accuracyM) => {
    expect(() => decide({
      submitted: { lat: phiChi.lat, lng: phiChi.lng, accuracyM },
    })).toThrowError(expect.objectContaining({ code: "checkin_location_inaccurate" }));
  });

  it("bypasses only the radius comparison while preserving the measured distance", () => {
    const submitted = { lat: 40.7128, lng: -74.006, accuracyM: null };
    const expectedDistance = distanceMetres(submitted, phiChi);

    expect(decide({ submitted, bypassGeofence: true })).toMatchObject({
      attendance: "present",
      distanceM: expectedDistance,
      verificationSkipped: true,
    });
  });

  it("still enforces the check-in window while the geofence is bypassed", () => {
    expect(() => decide({
      now: new Date(kickoffAt.getTime() + 110 * 60_000),
      bypassGeofence: true,
    })).toThrowError(expect.objectContaining({ code: "outside_checkin_window" }));
  });
});
