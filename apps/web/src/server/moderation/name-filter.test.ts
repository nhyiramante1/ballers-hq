import { describe, expect, it } from "vitest";

import { acceptableName, containsObjectionableName } from "./name-filter";

describe("server-side public-name moderation", () => {
  it.each([
    "Calvin Ballers",
    "Mandem FC",
    "Scunthorpe United",
    "Class Assignment",
    "Nhyira Mante",
  ])("allows an ordinary name: %s", (name) => {
    expect(containsObjectionableName(name)).toBe(false);
  });

  it.each([
    "shit club",
    "SH1T club",
    "s.h.i.t club",
    "s h i t club",
    "fück united",
  ])("refuses direct and cheaply obfuscated objectionable language: %s", (name) => {
    expect(containsObjectionableName(name)).toBe(true);
  });

  it("returns a trimmed value and a stable API refusal", () => {
    expect(acceptableName("  Friday Football  ", "Squad name")).toBe("Friday Football");
    expect(() => acceptableName("shit club", "Squad name")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});
