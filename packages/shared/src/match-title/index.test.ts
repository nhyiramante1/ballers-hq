import { describe, expect, it } from "vitest";

import { matchTitle } from "./index";

describe("matchTitle", () => {
  it("names an off-app matchup without inventing a squad", () => {
    expect(matchTitle({ squad: { name: "Home" }, venue: { name: "Pitch" }, opponentName: "Northside" }))
      .toBe("Home vs Northside");
  });
  it("uses the venue for an ordinary match and both squads for a challenge", () => {
    const venue = { name: "Phi Chi Field" };
    const squad = { name: "Riverside FC" };

    expect(matchTitle({ squad, venue, awaySquad: null })).toBe("Phi Chi Field");
    expect(matchTitle({ squad, venue, awaySquad: { name: "Eastside United" } }))
      .toBe("Riverside FC vs Eastside United");
  });

  it("uses a custom ordinary title but never overrides a squad matchup", () => {
    const input = { title: "Friday under the lights", squad: { name: "Home" }, venue: { name: "Pitch" } };
    expect(matchTitle(input)).toBe("Friday under the lights");
    expect(matchTitle({ ...input, awaySquad: { name: "Away" } })).toBe("Home vs Away");
  });
});
