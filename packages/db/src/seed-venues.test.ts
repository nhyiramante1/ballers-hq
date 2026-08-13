import { describe, expect, it } from "vitest";
import { requireConfirmedCoordinates } from "./seed-venues";

const validSeed = {
  id: "30000000-0000-4000-8000-000000000099",
  name: "Test Field",
  area: "Test Area",
  lat: 42.9,
  lng: -85.6,
  checkinRadiusM: 120,
  notes: "Test only",
};

describe("requireConfirmedCoordinates", () => {
  it.each([
    ["latitude", { lat: null }],
    ["longitude", { lng: null }],
  ])("refuses a missing %s", (_label, override) => {
    expect(() =>
      requireConfirmedCoordinates({ ...validSeed, ...override }),
    ).toThrow("coordinates are not confirmed");
  });

  it.each([
    ["latitude below range", { lat: -90.0001 }],
    ["latitude above range", { lat: 90.0001 }],
    ["longitude below range", { lng: -180.0001 }],
    ["longitude above range", { lng: 180.0001 }],
  ])("refuses %s", (_label, override) => {
    expect(() =>
      requireConfirmedCoordinates({ ...validSeed, ...override }),
    ).toThrow("coordinates are invalid");
  });

  it.each([
    ["a non-integer radius", 120.5],
    ["a zero radius", 0],
    ["a negative radius", -1],
  ])("refuses %s", (_label, checkinRadiusM) => {
    expect(() =>
      requireConfirmedCoordinates({ ...validSeed, checkinRadiusM }),
    ).toThrow("check-in radius is invalid");
  });

  it("returns an insertable venue when its pin and radius are valid", () => {
    const confirmed = requireConfirmedCoordinates(validSeed);

    expect(confirmed).toEqual(validSeed);
    expect(typeof confirmed.lat).toBe("number");
    expect(typeof confirmed.lng).toBe("number");
  });
});
