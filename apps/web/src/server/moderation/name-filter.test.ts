import { describe, expect, it } from "vitest";

import { acceptableName, acceptableText, containsObjectionableName, containsObjectionableText } from "./name-filter";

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

describe("server-side free-text moderation", () => {
  it.each([
    "Bring water. Meet by the south goal.",
    "Class is out at six, so kick off at seven.",
    "Pass the bibs to Sam and bring cones.",
    "The assistant coach has the ball.",
  ])("allows ordinary sentences without cross-word compaction: %s", (text) => {
    expect(containsObjectionableText(text)).toBe(false);
  });

  it.each(["This is a shit plan", "Bring the sh1t shirts", "That was s.h.i.t defending"])(
    "refuses direct and cheaply obfuscated language: %s",
    (text) => expect(containsObjectionableText(text)).toBe(true),
  );

  it("returns trimmed text with a field-shaped refusal", () => {
    expect(acceptableText("  Bring water.  ", "Notes")).toBe("Bring water.");
    expect(() => acceptableText("shit plan", "Notes")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});
