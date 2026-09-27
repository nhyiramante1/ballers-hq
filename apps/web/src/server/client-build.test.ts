import { describe, expect, it } from "vitest";

import { supportsBuild20 } from "./client-build";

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
