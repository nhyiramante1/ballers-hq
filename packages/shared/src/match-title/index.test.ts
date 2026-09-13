import { describe, expect, it } from "vitest";

import { matchTitle } from "./index";

describe("matchTitle", () => {
  it("uses the venue for an ordinary match and both squads for a challenge", () => {
    const venue = { name: "Phi Chi Field" };
    const squad = { name: "Riverside FC" };

    expect(matchTitle({ squad, venue, awaySquad: null })).toBe("Phi Chi Field");
    expect(matchTitle({ squad, venue, awaySquad: { name: "Eastside United" } }))
      .toBe("Riverside FC vs Eastside United");
  });
});
