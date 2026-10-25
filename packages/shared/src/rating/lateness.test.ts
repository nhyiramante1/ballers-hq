import { describe, expect, it } from "vitest";
import { applyLatenessPenalty, LATENESS_RULES_VERSION, LEGACY_LATENESS_RULES_VERSION, TEN_MINUTE_LATENESS_RULES_VERSION, type LatenessRatingInput } from "./lateness";
import { computePlayerRating, ratingMatchWeight } from "./index";

const kickoffAt = new Date("2026-10-18T21:00:00Z");
const at = (seconds: number) => new Date(kickoffAt.getTime() + seconds * 1000);
const base: LatenessRatingInput = {
  rawEngineScore: 80,
  rawDayScore: 70,
  raterCount: 3,
  kickoffAt,
  arrivalAt: at(45 * 60),
  commitment: "before_kickoff",
  excused: false,
};

describe("approved lateness penalty", () => {
  it.each([
    [-60, 0], [0, 0], [60, 0], [61, 1], [300, 1], [660, 1], [661, 2],
    [15 * 60, 2], [20 * 60, 2], [45 * 60, 5], [60 * 60, 6],
  ])("v2 (recorded on 10-24 reveals) charges %s seconds late by started blocks after one minute: %s", (seconds, penalty) => {
    expect(applyLatenessPenalty({ ...base, rulesVersion: TEN_MINUTE_LATENESS_RULES_VERSION, arrivalAt: at(seconds) }).penalty).toBe(penalty);
  });

  // Owner, Sun 2026-10-25: up to 5 min 0; over 5 up to 10 -1; over 10 up to 20 -2; over 20 up to 30 -3; ...
  it.each([
    [-60, 0], [0, 0], [120, 0], [300, 0], [301, 1], [360, 1], [600, 1], [601, 2], [660, 2],
    [20 * 60, 2], [20 * 60 + 1, 3], [21 * 60, 3], [30 * 60, 3], [30 * 60 + 1, 4], [45 * 60, 5], [60 * 60, 6],
  ])("v3 (current) charges %s seconds late: %s - five minutes are free", (seconds, penalty) => {
    const result = applyLatenessPenalty({ ...base, arrivalAt: at(seconds) });
    expect(result.rulesVersion).toBe(LATENESS_RULES_VERSION);
    expect(result.penalty).toBe(penalty);
  });

  it("v3 still caps a very late arrival exactly as before (146 minutes, 3 raters)", () => {
    expect(applyLatenessPenalty({ ...base, arrivalAt: at(146 * 60) }).penalty).toBe(10);
  });

  it.each([[3, 10], [6, 8], [12, 7]])("caps %s raters at %s visible day points", (raterCount, cap) => {
    const result = applyLatenessPenalty({ ...base, raterCount, arrivalAt: at(120 * 60) });
    expect(result.cap).toBe(cap);
    expect(result.penalty).toBe(cap);
    expect(result.penalty * ratingMatchWeight(raterCount)).toBeCloseTo(6, 12);
    expect(applyLatenessPenalty({ ...base, raterCount, arrivalAt: at(15 * 60) }).penalty).toBe(2);
  });

  it("preserves fractional caps and converts the deduction rather than confusing scales", () => {
    const result = applyLatenessPenalty({ ...base, raterCount: 7, arrivalAt: at(7200) });
    expect(result.penalty).toBeCloseTo(6 + 12 / 7, 12);
    expect(result.adjustedDayScore).toBeCloseTo(70 - result.penalty, 12);
    expect(result.adjustedEngineScore).toBeCloseTo(80 - result.penalty * 49 / 80, 12);
  });

  it.each([0, 1, 2])("does not deduct below the privacy threshold (%s raters)", (raterCount) => {
    expect(applyLatenessPenalty({ ...base, raterCount })).toMatchObject({
      reason: "not_enough_raters", penalty: 0, cap: null,
      adjustedEngineScore: 80, adjustedDayScore: 70,
    });
  });

  it.each([
    { commitment: "walk_in" as const, reason: "walk_in" },
    { commitment: "unknown" as const, reason: "unknown" },
    { excused: true, reason: "excused" },
    { arrivalAt: null, reason: "unknown" },
  ])("exempts $reason without guessing arrival/commitment", ({ reason, ...override }) => {
    expect(applyLatenessPenalty({ ...base, ...override })).toMatchObject({
      reason, penalty: 0, adjustedEngineScore: 80, adjustedDayScore: 70,
    });
  });

  it.each([[600, 0], [660, 0], [661, 1], [1260, 1], [1261, 2]])(
    "v2 uses declared ETA plus ten minutes, then the first-minute grace (%s seconds after ETA)",
    (seconds, penalty) => {
      const arrangedArrivalAt = at(3600);
      const arrivalAt = at(3600 + seconds);
      expect(applyLatenessPenalty({ ...base, rulesVersion: TEN_MINUTE_LATENESS_RULES_VERSION, arrangedArrivalAt, arrivalAt }).penalty).toBe(penalty);
    },
  );

  it.each([[600, 0], [900, 0], [901, 1], [1200, 1], [1201, 2]])(
    "v3 uses declared ETA plus ten minutes, then the five free minutes (%s seconds after ETA)",
    (seconds, penalty) => {
      expect(applyLatenessPenalty({ ...base, arrangedArrivalAt: at(3600), arrivalAt: at(3600 + seconds) }).penalty).toBe(penalty);
    },
  );

  it("bounds the actual deduction by either scale's floor", () => {
    const engineFloor = applyLatenessPenalty({ ...base, rawEngineScore: 51 });
    expect(engineFloor.adjustedEngineScore).toBe(50);
    expect(engineFloor.penalty).toBeCloseTo(80 / 49, 12);
    const dayFloor = applyLatenessPenalty({ ...base, rawDayScore: 21 });
    expect(dayFloor.adjustedDayScore).toBe(20);
    expect(dayFloor.penalty).toBe(1);
    expect(applyLatenessPenalty({ ...base, rawEngineScore: 50 }).penalty).toBe(0);
    expect(applyLatenessPenalty({ ...base, rawDayScore: 20 }).penalty).toBe(0);
  });

  it("retains raw scores and version and is repeatable without mutating input", () => {
    const input = Object.freeze({ ...base });
    const result = applyLatenessPenalty(input);
    expect(result).toMatchObject({ rawEngineScore: 80, rawDayScore: 70, rulesVersion: LATENESS_RULES_VERSION });
    expect(applyLatenessPenalty(input)).toEqual(result);
    expect(input.rawEngineScore).toBe(80);
  });

  it.each([[3, 2.296875], [6, 2.1], [12, 1.9788461538461537]])(
    "feeds one adjusted match into current rating, not a per-rater deduction (%s raters)",
    (raterCount, expectedCost) => {
      const result = applyLatenessPenalty({ ...base, raterCount, arrivalAt: at(7200) });
      const raw = computePlayerRating([{ score: base.rawEngineScore, raterCount }]);
      const adjusted = computePlayerRating([{ score: result.adjustedEngineScore, raterCount }]);
      expect(raw - adjusted).toBeCloseTo(expectedCost, 12);
    },
  );

  it("maintains floors, monotonic time and bounded weighted costs across squad sizes", () => {
    for (let raterCount = 3; raterCount <= 100; raterCount++) {
      let previous = 0;
      for (let minutes = 0; minutes <= 180; minutes++) {
        const result = applyLatenessPenalty({ ...base, raterCount, arrivalAt: at(minutes * 60) });
        expect(result.penalty).toBeGreaterThanOrEqual(previous);
        expect(result.penalty * ratingMatchWeight(raterCount)).toBeLessThanOrEqual(6 + 1e-12);
        expect(result.adjustedEngineScore).toBeGreaterThanOrEqual(50);
        expect(result.adjustedDayScore).toBeGreaterThanOrEqual(20);
        previous = result.penalty;
      }
    }
  });

  it.each([
    { rulesVersion: "unknown-version" }, { rawEngineScore: NaN }, { rawEngineScore: 49 }, { rawEngineScore: 100 },
    { rawDayScore: Infinity }, { rawDayScore: 19 }, { rawDayScore: 101 },
    { raterCount: -1 }, { raterCount: 2.5 }, { raterCount: NaN },
    { kickoffAt: new Date(NaN) }, { arrivalAt: new Date(NaN) }, { arrangedArrivalAt: new Date(NaN) },
  ])("refuses invalid input %o", (override) => {
    expect(() => applyLatenessPenalty({ ...base, ...override })).toThrow(RangeError);
  });
});

for (const [rulesVersion, expected] of [[LEGACY_LATENESS_RULES_VERSION, [2, 5, 9, 10]], [TEN_MINUTE_LATENESS_RULES_VERSION, [1, 3, 5, 6]], [LATENESS_RULES_VERSION, [1, 3, 5, 6]]] as const) {
  it.each([9, 25, 45, 60])(`uses recorded ${rulesVersion} at %s minutes`, minutes => {
    const result = applyLatenessPenalty({ ...base, rulesVersion, arrivalAt: at(minutes * 60) });
    expect(result.rulesVersion).toBe(rulesVersion);
    expect(result.penalty).toBe(expected[[9, 25, 45, 60].indexOf(minutes)]);
  });
}
