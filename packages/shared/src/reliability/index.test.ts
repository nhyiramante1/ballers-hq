import { describe, expect, it } from "vitest";

import {
  expectedTurnout,
  punctualityMinutes,
  reliabilityBadge,
  showRate,
  showsReliabilityMark,
  type MatchOutcome,
} from "./index.js";

const KICKOFF = new Date("2026-08-12T20:00:00.000Z");

function outcome(
  attendance: MatchOutcome["attendance"],
  checkInOffsetMinutes: number | null = null,
): MatchOutcome {
  return {
    kickoffAt: KICKOFF,
    attendance,
    checkedInAt:
      checkInOffsetMinutes === null
        ? null
        : new Date(KICKOFF.getTime() + checkInOffsetMinutes * 60_000),
  };
}

describe("showRate", () => {
  it("returns exactly the 0.8 prior for empty history", () => {
    expect(showRate([])).toBe(0.8);
  });

  it("smooths a new player's single no-show and keeps their badge new", () => {
    const rate = showRate([outcome("no_show")]);

    expect(rate).toBeCloseTo(0.6);
    expect(reliabilityBadge(rate, 1)).toBe("new");
  });

  it("weights a recent appearance more than an older appearance", () => {
    const recentShow = showRate([outcome("present", 0), outcome("no_show")]);
    const olderShow = showRate([outcome("no_show"), outcome("present", 0)]);

    expect(recentShow).toBeGreaterThan(olderShow);
  });

  it("uses exactly the most recent twenty outcomes", () => {
    const twentyShows = Array.from({ length: 20 }, () => outcome("present", 0));
    const withIgnoredOlderNoShow = [...twentyShows, outcome("no_show")];

    expect(showRate(withIgnoredOlderNoShow)).toBe(showRate(twentyShows));
  });

  it("counts late attendance as showing up", () => {
    expect(showRate([outcome("late", 12)])).toBe(showRate([outcome("present", 0)]));
  });
});

describe("expectedTurnout", () => {
  it("sums verified players' show rates", () => {
    expect(expectedTurnout([0.8, 0.75, 0.95])).toBeCloseTo(2.5);
    expect(expectedTurnout([])).toBe(0);
  });
});

describe("punctualityMinutes", () => {
  it("returns null when no shown outcome has a check-in", () => {
    expect(punctualityMinutes([outcome("no_show"), outcome("present")])).toBeNull();
  });

  it("returns the middle value for an odd number of check-ins", () => {
    expect(
      punctualityMinutes([outcome("present", 15), outcome("late", 5), outcome("present", 10)]),
    ).toBe(10);
  });

  it("averages the two middle values for an even number of check-ins", () => {
    expect(
      punctualityMinutes([
        outcome("present", 20),
        outcome("present", 5),
        outcome("late", 15),
        outcome("present", 10),
      ]),
    ).toBe(12.5);
  });

  it("returns negative minutes for an early median check-in", () => {
    expect(
      punctualityMinutes([outcome("present", -12), outcome("present", -5), outcome("late", 2)]),
    ).toBe(-5);
  });

  it("ignores a no-show even if a check-in timestamp is present", () => {
    expect(punctualityMinutes([outcome("present", 4), outcome("no_show", 90)])).toBe(4);
  });
});

describe("reliabilityBadge", () => {
  it("returns new below three matches regardless of rate", () => {
    expect(reliabilityBadge(1, 2)).toBe("new");
    expect(reliabilityBadge(0, 0)).toBe("new");
  });

  it("uses always at its exact threshold", () => {
    expect(reliabilityBadge(0.9, 3)).toBe("always");
  });

  it("uses usually at its exact lower threshold and below always", () => {
    expect(reliabilityBadge(0.7, 3)).toBe("usually");
    expect(reliabilityBadge(0.8999, 3)).toBe("usually");
  });

  it("uses flaky below the usually threshold", () => {
    expect(reliabilityBadge(0.6999, 3)).toBe("flaky");
  });
});

describe("showsReliabilityMark", () => {
  it("marks the top tier", () => {
    expect(showsReliabilityMark("always")).toBe(true);
  });

  // The regression this guards. `flaky` once rendered as "Flaky" in amber beside a named
  // teammate on the match detail roster, while the squad screen and the public page had
  // already been made positive-only. The rule was declared per call site, so one surface
  // kept the label.
  it.each(["new", "usually", "flaky"] as const)("renders no mark for %s", (badge) => {
    expect(showsReliabilityMark(badge)).toBe(false);
  });

  // Swept rather than enumerated, so a tier added to the badge union later cannot quietly
  // default to being labelled.
  it("marks exactly one of every tier reliabilityBadge can return", () => {
    const tiers = [
      reliabilityBadge(0.95, 3),
      reliabilityBadge(0.8, 3),
      reliabilityBadge(0.5, 3),
      reliabilityBadge(1, 0),
    ];
    expect(tiers.filter(showsReliabilityMark)).toEqual(["always"]);
  });
});
