import { describe, expect, it } from "vitest";

import { clientBuildPolicy, readAppStoreUrl, readBuildThreshold } from "./client-policy";

describe("readBuildThreshold", () => {
  it("reads a threshold the owner set", () => {
    expect(readBuildThreshold("19")).toBe(19);
    expect(readBuildThreshold("0")).toBe(0);
  });

  /**
   * **The case the review is told to check explicitly.** A gate that defaults on locks real people
   * out of a working app over a variable nobody has set yet.
   */
  it("treats an unset variable as off", () => {
    expect(readBuildThreshold(undefined)).toBe(0);
    expect(readBuildThreshold("")).toBe(0);
    expect(readBuildThreshold("   ")).toBe(0);
  });

  /**
   * Every one of these is a plausible thing to paste into a Vercel field, and every one of them
   * has to land on "off" rather than on some number that happens to fall out of `Number()`.
   */
  it("treats anything that is not a whole number as off", () => {
    expect(readBuildThreshold("1.0.0")).toBe(0);
    expect(readBuildThreshold("19.5")).toBe(0);
    expect(readBuildThreshold("1e3")).toBe(0);
    expect(readBuildThreshold("-19")).toBe(0);
    expect(readBuildThreshold("v19")).toBe(0);
    expect(readBuildThreshold("nineteen")).toBe(0);
  });

  it("tolerates surrounding whitespace", () => {
    expect(readBuildThreshold(" 19 ")).toBe(19);
  });
});

describe("clientBuildPolicy", () => {
  it("ships switched off", () => {
    expect(clientBuildPolicy({})).toEqual({
      minimumBuild: 0,
      recommendedBuild: 0,
      appStoreUrl: null,
    });
  });

  it("reads each threshold from its own variable", () => {
    expect(clientBuildPolicy({ CLIENT_MINIMUM_BUILD: "19", CLIENT_RECOMMENDED_BUILD: "21" }))
      .toEqual({ minimumBuild: 19, recommendedBuild: 21, appStoreUrl: null });
  });

  /** One set and the other not is the ordinary first step: nudge everybody, block nobody. */
  it("allows a recommendation with no minimum", () => {
    expect(clientBuildPolicy({ CLIENT_RECOMMENDED_BUILD: "21" }))
      .toEqual({ minimumBuild: 0, recommendedBuild: 21, appStoreUrl: null });
  });

  it("does not let one variable's value stand in for the other", () => {
    expect(clientBuildPolicy({ CLIENT_MINIMUM_BUILD: "19" }))
      .toEqual({ minimumBuild: 19, recommendedBuild: 0, appStoreUrl: null });
  });
});

describe("readAppStoreUrl", () => {
  it("accepts a complete HTTPS destination", () => {
    expect(readAppStoreUrl(" https://apps.apple.com/us/app/calvin-ballers/id1234567890 "))
      .toBe("https://apps.apple.com/us/app/calvin-ballers/id1234567890");
    expect(readAppStoreUrl("https://testflight.apple.com/join/example"))
      .toBe("https://testflight.apple.com/join/example");
  });

  it("fails closed to no button for missing, malformed, or non-HTTPS values", () => {
    expect(readAppStoreUrl(undefined)).toBeNull();
    expect(readAppStoreUrl("not a URL")).toBeNull();
    expect(readAppStoreUrl("http://apps.apple.com/app/id123")).toBeNull();
    expect(readAppStoreUrl("itms-apps://apps.apple.com/app/id123")).toBeNull();
  });
});
