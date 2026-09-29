import { describe, expect, it } from "vitest";

import { parseInitialCoordinate, pickerReturnUrl, roundedCoordinate } from "./location";

describe("pick-location coordinate boundary", () => {
  it("accepts a complete in-range starting coordinate", () => {
    expect(parseInitialCoordinate({ lat: "42.9295", lng: "-85.5892" })).toEqual({
      latitude: 42.9295,
      longitude: -85.5892,
    });
  });

  it.each([
    [{ lat: "", lng: "-85" }],
    [{ lat: "42", lng: "" }],
    [{ lat: "91", lng: "0" }],
    [{ lat: "0", lng: "181" }],
    [{ lat: "north", lng: "west" }],
    [{ lat: ["42"], lng: undefined }],
  ])("rejects an incomplete or invalid starting coordinate", (input) => {
    expect(parseInitialCoordinate(input)).toBeNull();
  });

  it("rounds returned coordinates to six decimal places", () => {
    expect(roundedCoordinate({ latitude: 42.9295128, longitude: -85.5892449 })).toEqual({
      latitude: 42.929513,
      longitude: -85.589245,
    });
    expect(pickerReturnUrl({ latitude: 42.9295128, longitude: -85.5892449 }))
      .toBe("realballers://venue-pin?lat=42.929513&lng=-85.589245");
  });

  it("never builds an app redirect for an invalid pin", () => {
    expect(pickerReturnUrl({ latitude: Number.NaN, longitude: 0 })).toBeNull();
    expect(pickerReturnUrl({ latitude: 0, longitude: 181 })).toBeNull();
  });
});
