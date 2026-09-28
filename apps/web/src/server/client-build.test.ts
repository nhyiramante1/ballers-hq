import { describe, expect, it } from "vitest";

import { supportsBuild20, supportsSocialPlatform } from "./client-build";

function request(build?: string) {
  return new Request("https://ball.example/api/me", {
    ...(build === undefined ? {} : { headers: { "X-Client-Build": build } }),
  });
}

describe("supportsBuild20", () => {
  it.each([
    [undefined, false],
    ["19", false],
    ["19.5", false],
    ["20", true],
    ["21", true],
    ["20.5", false],
    ["garbage", false],
  ])("treats %s as %s", (build, expected) => {
    expect(supportsBuild20(request(build))).toBe(expected);
  });
});

describe("supportsSocialPlatform", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["social-platform", true],
    [" lineup , social-platform ", true],
    ["social-platforms", false],
    ["Social-Platform", false],
  ])("treats capabilities %j as %s", (capabilities, expected) => {
    const headers: Record<string, string> = { "X-Client-Build": "20" };
    if (capabilities !== undefined) headers["X-Client-Capabilities"] = capabilities;
    expect(supportsSocialPlatform(new Request("https://ball.example/api/me", { headers }))).toBe(expected);
  });
});
