import { describe, expect, it } from "vitest";
import { canChallengeMatchResult, canReportMatchResult } from "./result-authority";

describe("organiser result authority", () => {
  const organiserId = "00000000-0000-4000-8000-000000000001";

  it("gives an organiser fixture's report and correction exclusively to its organiser", () => {
    const match = { organizerUserId: organiserId };

    expect(canReportMatchResult(match, organiserId, { controlsHome: false })).toBe(true);
    expect(canReportMatchResult(match, "home-chair", { controlsHome: true })).toBe(false);
    expect(canReportMatchResult(match, "away-chair", { controlsHome: false })).toBe(false);
  });

  it.each([
    ["home chair", { controlsHome: true, controlsAway: false }],
    ["away chair", { controlsHome: false, controlsAway: true }],
  ])("lets the %s challenge a result filed by the organiser", (_label, authority) => {
    expect(canChallengeMatchResult({
      organizerUserId: organiserId,
      resultReportedBy: organiserId,
    }, authority)).toBe(true);
  });

  it("preserves home reporting and away-only challenges without an organiser", () => {
    const ordinary = { organizerUserId: null, resultReportedBy: "home-chair" };

    expect(canReportMatchResult(ordinary, "home-chair", { controlsHome: true })).toBe(true);
    expect(canReportMatchResult(ordinary, "away-chair", { controlsHome: false })).toBe(false);
    expect(canChallengeMatchResult(ordinary, { controlsHome: true, controlsAway: false })).toBe(false);
    expect(canChallengeMatchResult(ordinary, { controlsHome: false, controlsAway: true })).toBe(true);
  });

  it("keeps a legacy report with no stored reporter on the away-only rule", () => {
    expect(canChallengeMatchResult({
      organizerUserId: organiserId,
      resultReportedBy: null,
    }, { controlsHome: true, controlsAway: false })).toBe(false);
  });
});
