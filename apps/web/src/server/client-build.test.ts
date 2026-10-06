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

describe("the app's web build", () => {
  it("is always current: it names itself, never a build number", () => {
    const web = (headers: Record<string, string>) =>
      supportsBuild20(new Request("https://ball.example/api/me", { headers }));
    expect(web({ "X-Client-Platform": "web" })).toBe(true);
    expect(web({ "X-Client-Platform": "Web" })).toBe(false);
    expect(web({ "X-Client-Platform": "ios" })).toBe(false);
    expect(web({ "X-Client-Platform": "web", "X-Client-Build": "19" })).toBe(true);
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
