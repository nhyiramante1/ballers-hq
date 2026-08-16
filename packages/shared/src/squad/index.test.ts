import { describe, expect, it } from "vitest";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME, normalizeSquadHandle } from "./index";

describe("squad handle", () => {
  it("collapses case, spacing and punctuation so lookalikes collide", () => {
    // The point of the handle: these are all one squad, not four that a person searching
    // would have to choose between.
    const same = ["Mandem Ballers", "mandem ballers", "  Mandem   Ballers  ", "Mandem-Ballers!"];
    const handles = new Set(same.map(normalizeSquadHandle));

    expect(handles).toEqual(new Set(["mandem-ballers"]));
  });

  it("keeps genuinely different names apart", () => {
    expect(normalizeSquadHandle("Monday 5v5s")).toBe("monday-5v5s");
    expect(normalizeSquadHandle("Monday 6v6s")).toBe("monday-6v6s");
  });

  it("never leaves a leading or trailing separator", () => {
    for (const name of ["  Calvin  ", "---Calvin---", "!Calvin!"]) {
      const handle = normalizeSquadHandle(name);
      expect(handle).toBe("calvin");
      expect(handle.startsWith("-")).toBe(false);
      expect(handle.endsWith("-")).toBe(false);
    }
  });

  /**
   * The documented limitation, pinned so it is a known state rather than a surprise. A name
   * with no ASCII alphanumerics normalises to nothing, and a caller must reject that instead
   * of storing an empty handle that would collide with every other empty one.
   */
  it("produces an empty handle for a name with nothing to normalise", () => {
    expect(normalizeSquadHandle("！！！")).toBe("");
    expect(normalizeSquadHandle("   ")).toBe("");
  });

  it("derives the legacy handle from the legacy name", () => {
    expect(LEGACY_SQUAD_HANDLE).toBe("calvin-ballers");
    expect(LEGACY_SQUAD_HANDLE).toBe(normalizeSquadHandle(LEGACY_SQUAD_NAME));
  });
});
