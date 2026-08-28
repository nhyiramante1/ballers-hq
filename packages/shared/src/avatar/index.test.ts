import { describe, expect, it } from "vitest";

import {
  DEMO_AVATAR,
  avatarAccessibility,
  demoAvatarFromUrl,
  demoAvatarUrl,
  initialsFor,
} from "./index";

describe("demo avatar references", () => {
  it("round-trips every bundled demo avatar without accepting arbitrary values", () => {
    for (const avatar of DEMO_AVATAR) {
      expect(demoAvatarFromUrl(demoAvatarUrl(avatar))).toBe(avatar);
    }

    expect(demoAvatarFromUrl(null)).toBeNull();
    expect(demoAvatarFromUrl("https://example.com/avatar.png")).toBeNull();
    expect(demoAvatarFromUrl("demo-avatar:not-a-player")).toBeNull();
  });
});

describe("initialsFor", () => {
  it("takes first and last for a full name", () => {
    expect(initialsFor("Nhyira Mante")).toBe("NM");
  });

  it("skips middle names rather than running out of room", () => {
    expect(initialsFor("Kwame Nkrumah Osei")).toBe("KO");
  });

  it("gives a single letter for one word", () => {
    // Not "SA": two characters of one word reads as a truncation bug, not a monogram.
    expect(initialsFor("Sam")).toBe("S");
  });

  it("treats hyphens and extra spaces as separators", () => {
    expect(initialsFor("Osei-Bonsu")).toBe("OB");
    expect(initialsFor("  kwame   osei  ")).toBe("KO");
  });

  it("upper-cases whatever it finds", () => {
    expect(initialsFor("kwame osei")).toBe("KO");
  });

  it("never returns an empty string", () => {
    // The circle is a fixed-size element. An empty monogram is an empty hole in a
    // roster, which reads as a rendering failure rather than a missing photo.
    for (const name of ["", "   ", "!!!", "-", "\t\n"]) {
      expect(initialsFor(name).length).toBeGreaterThan(0);
    }
  });

  it("does not split a surrogate pair", () => {
    // `𝒩` is a letter outside the basic plane, so it survives the word split and is a
    // real initial. `charAt(0)` here would return half a code point and render as a
    // replacement box — the reason this function iterates code points.
    expect(initialsFor("𝒩ana Yaw")).toBe("𝒩Y".toLocaleUpperCase());
  });

  it("treats an emoji as a separator rather than an initial", () => {
    // Not what I first asserted, and the code is right: an emoji is neither a letter nor
    // a digit, so "😀 Kofi" is one word. A monogram of "😀" would say nothing about who
    // the person is, which is the entire job of the placeholder.
    expect(initialsFor("😀 Kofi")).toBe("K");
  });

  it("handles a name that is only a single character", () => {
    expect(initialsFor("K")).toBe("K");
  });
});

describe("avatarAccessibility", () => {
  it("hides the avatar when the name is already visible", () => {
    // Otherwise every roster row announces the same person twice.
    expect(avatarAccessibility("Nhyira Mante", true)).toEqual({ hidden: true });
  });

  it("labels the avatar when it stands alone", () => {
    expect(avatarAccessibility("Nhyira Mante", false)).toEqual({
      hidden: false,
      label: "Nhyira Mante",
    });
  });
});
