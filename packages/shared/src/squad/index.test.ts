import { describe, expect, it } from "vitest";
import {
  LEGACY_SQUAD_HANDLE,
  LEGACY_SQUAD_NAME,
  normalizeSquadHandle,
  rankSquadOpponentSuggestions,
  matchOffAppOpponentName,
  squadCrest,
} from "./index";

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

describe("matchOffAppOpponentName", () => {
  const squad = (name: string) => ({
    id: normalizeSquadHandle(name),
    name,
    handle: normalizeSquadHandle(name),
    crest: null,
    memberCount: 4,
  });
  const rows = [
    squad("Unatletico Madrid"),
    { ...squad("Café Athletic F.C."), handle: "cafe-club" },
    squad("Northside United"),
  ];

  it.each([
    ["UNATLETICO MADRID", "name"],
    ["Unathletico Madrid", "close"],
    ["Unatletico Madrd", "close"],
    ["Cafe Athletic FC", "name"],
    ["cafe-club", "handle"],
  ] as const)("matches %s with reason %s", (input, reason) => {
    expect(matchOffAppOpponentName(rows, input)).toEqual([
      expect.objectContaining({ name: expect.any(String), reason }),
    ]);
  });

  it.each(["FC", "united", "No relation at all"])("does not guess for %s", (input) => {
    expect(matchOffAppOpponentName(rows, input)).toEqual([]);
  });

  it("returns no more than three deterministic candidates", () => {
    const many = Array.from({ length: 5 }, (_, index) => squad(`Calvin Ballers ${index}`));
    expect(matchOffAppOpponentName(many, "Calvin Ballers")).toHaveLength(3);
  });
});

describe("opponent suggestions", () => {
  const squad = (id: string, name = `Squad ${id}`) => ({
    id,
    name,
    handle: normalizeSquadHandle(name),
    crest: null,
    memberCount: 4,
  });

  it("fills recent then deduplicated frequent rows with deterministic boundary ties", () => {
    const eligible = ["g", "f", "e", "d", "c", "b", "a"].map((id) => squad(id));
    const history = [
      { opponentId: "d", latestEndedAt: "2026-09-07T20:00:00.000Z", matchupCount: 3 },
      { opponentId: "d", latestEndedAt: "2026-09-06T20:00:00.000Z", matchupCount: 3 },
      { opponentId: "c", latestEndedAt: "2026-09-11T20:00:00.000Z", matchupCount: 1 },
      { opponentId: "b", latestEndedAt: "2026-09-11T20:00:00.000Z", matchupCount: 2 },
      { opponentId: "a", latestEndedAt: "2026-09-12T20:00:00.000Z", matchupCount: 1 },
      { opponentId: "e", latestEndedAt: "2026-09-09T20:00:00.000Z", matchupCount: 5 },
      { opponentId: "f", latestEndedAt: "2026-09-09T20:00:00.000Z", matchupCount: 5 },
      { opponentId: "g", latestEndedAt: "2026-09-08T20:00:00.000Z", matchupCount: 6 },
    ];

    expect(rankSquadOpponentSuggestions(eligible, history).map(({ id, reason }) => [id, reason]))
      .toEqual([
        ["a", "recent"], ["b", "recent"], ["c", "recent"],
        ["g", "frequent"], ["d", "frequent"], ["e", "frequent"],
      ]);
    expect(rankSquadOpponentSuggestions([...eligible].reverse(), [...history].reverse()))
      .toEqual(rankSquadOpponentSuggestions(eligible, history));
  });

  it("fills short history from normalized-name discovery without relabelling it frequent", () => {
    const eligible = [squad("z", "Éclair"), squad("a", "Alpha"), squad("b", "Bravo")];
    expect(rankSquadOpponentSuggestions(eligible, [{
      opponentId: "b",
      latestEndedAt: "2026-09-12T20:00:00.000Z",
      matchupCount: 1,
    }]).map(({ id, reason }) => [id, reason])).toEqual([
      ["b", "recent"], ["a", "discover"], ["z", "discover"],
    ]);
  });

  it("filters historical rows that are absent from the current eligible set", () => {
    expect(rankSquadOpponentSuggestions([squad("public")], [{
      opponentId: "private",
      latestEndedAt: "2026-09-12T20:00:00.000Z",
      matchupCount: 9,
    }])).toEqual([{ ...squad("public"), reason: "discover" }]);
  });
});

/**
 * CV-138 review: this function had no test at all, despite being exactly the "critical, could
 * be wrong in a way the suite would not notice" kind of logic — three independent nullable
 * columns with no database constraint tying them together, assembled into the one contract
 * shape every crest-carrying schema returns.
 */
describe("squadCrest", () => {
  it("assembles a complete, valid row into the nested shape", () => {
    expect(squadCrest("lion", "crimson", "gold")).toEqual({
      id: "lion",
      primary: "crimson",
      secondary: "gold",
    });
  });

  it("is null when all three columns are null — every squad before this feature", () => {
    expect(squadCrest(null, null, null)).toBeNull();
  });

  /**
   * **The judgement call the review asked about, pinned rather than left to trust.** A shape
   * with one missing colour must not exist — the reviewed reasoning is that inventing the
   * absent half would paint a squad a colour nobody chose and hide that something went wrong
   * writing it. Mutation-checked below: defaulting the missing colour instead would still pass
   * every test except the three in this block.
   */
  it("treats a partial row as fully absent rather than defaulting the missing half", () => {
    expect(squadCrest("lion", "crimson", null)).toBeNull();
    expect(squadCrest("lion", null, "gold")).toBeNull();
    expect(squadCrest(null, "crimson", "gold")).toBeNull();
  });

  it("treats undefined the same as null, for a caller that omits rather than nulls a column", () => {
    expect(squadCrest(undefined, undefined, undefined)).toBeNull();
    expect(squadCrest("lion", "crimson", undefined)).toBeNull();
  });

  /**
   * **Unknown values fall back to absent, not to a throw.** `contract.ts`'s own words: "an app
   * that has not shipped a new crest yet degrades quietly instead of rendering nothing." A
   * stored id or colour from a future palette must not crash an older client reading it.
   */
  it("treats an unrecognised id or colour as absent rather than throwing", () => {
    expect(squadCrest("a-future-crest-nobody-shipped-yet", "crimson", "gold")).toBeNull();
    expect(squadCrest("lion", "a-future-colour", "gold")).toBeNull();
    expect(squadCrest("", "", "")).toBeNull();
  });
});
