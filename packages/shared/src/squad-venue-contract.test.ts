import { describe, expect, it } from "vitest";

import { createSquadVenueInput, venueSchema } from "./contract";

const recommended = {
  id: "30000000-0000-4000-8000-000000000001",
  name: "Phi Chi Field",
  area: "Calvin University",
  lat: 42.93,
  lng: -85.58,
  checkinRadiusM: 120,
};

describe("squad pitches contract (owner, 2026-09-28)", () => {
  it("still parses a Recommended venue exactly as builds 19 and 20 receive it", () => {
    expect(venueSchema.parse(recommended)).toEqual(recommended);
  });

  it("parses a squad pitch with its origin, directions and pitch count", () => {
    const pitch = venueSchema.parse({
      ...recommended,
      squadId: "40000000-0000-4000-8000-000000000001",
      addedByName: "Riverside FC",
      notes: "Behind the gym",
      pitchCount: 2,
    });
    expect(pitch.squadId).toBe("40000000-0000-4000-8000-000000000001");
    expect(pitch.pitchCount).toBe(2);
  });

  it("accepts a well-formed new pitch and refuses impossible coordinates or counts", () => {
    const input = { name: "  Knollcrest Field 2 ", lat: 42.9, lng: -85.6, source: "here" as const };
    expect(createSquadVenueInput.parse(input).name).toBe("Knollcrest Field 2");
    expect(createSquadVenueInput.safeParse({ ...input, lat: 91 }).success).toBe(false);
    expect(createSquadVenueInput.safeParse({ ...input, pitchCount: 0 }).success).toBe(false);
    expect(createSquadVenueInput.safeParse({ ...input, name: "a" }).success).toBe(false);
    expect(createSquadVenueInput.safeParse({ ...input, source: "guess" }).success).toBe(false);
  });
});
