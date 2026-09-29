import { describe, expect, it } from "vitest";
import { toVenue } from "./service";

describe("toVenue", () => {
  it("projects exactly the public contract fields including squad pitch metadata", () => {
    const createdAt = new Date("2026-08-13T12:00:00.000Z");
    expect(toVenue({
      id: "0198f071-6025-7000-8000-000000000001",
      name: "Grandville",
      area: "Grand Rapids",
      lat: 42.9634,
      lng: -85.6681,
      checkinRadiusM: 220,
      timezone: "America/Detroit",
      notes: "Do not expose this operational note",
      squadId: null,
      addedBy: null,
      pitchCount: null,
      isActive: true,
      createdAt,
    })).toEqual({
      id: "0198f071-6025-7000-8000-000000000001",
      name: "Grandville",
      area: "Grand Rapids",
      lat: 42.9634,
      lng: -85.6681,
      checkinRadiusM: 220,
      squadId: null,
      addedByName: null,
      notes: "Do not expose this operational note",
      pitchCount: null,
    });
  });
});
