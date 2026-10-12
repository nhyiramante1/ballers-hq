import { describe, expect, it } from "vitest";

import { createMockApi, createReviewFixtureState, type MockState } from "./index";

const NOW = new Date("2026-09-13T12:00:00.000Z");

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * **A genuinely unused id.** `60000000-…-000000000003` is the demo world's first opponent squad —
 * `fixtureId(6, index + 3)` — so pushing a fixture squad with it produced two squads sharing one
 * identity, and five suggestions carrying four unique ids. Outside the `60000000` series nothing
 * can collide with a demo world that keeps growing.
 */
const ADDED_FALLBACK_ID = "61000000-0000-4000-8000-000000000001";

function suggestionState(): MockState {
  const state = createReviewFixtureState(NOW);
  const home = state.squads[0];
  const away = state.squads[1];
  const template = state.matches[0];
  if (!home || !away || !template) throw new Error("Missing review suggestion fixtures");
  state.squads.push({
    ...clone(away),
    id: ADDED_FALLBACK_ID,
    name: "Another Public Squad",
    handle: "another-public-squad",
    memberIds: [],
    createdBy: state.currentUserId,
  });
  state.matches = [{
    ...clone(template),
    id: "70000000-0000-4000-8000-000000000001",
    slug: "accepted-ended-suggestion",
    squad: { id: home.id, name: home.name, crest: home.crest, timezone: home.timezone },
    awaySquad: { id: away.id, name: away.name, crest: away.crest, timezone: away.timezone },
    opponentResponse: { status: "accepted", respondedAt: "2026-09-10T12:00:00.000Z" },
    kickoffAt: "2026-09-11T12:00:00.000Z",
    durationMin: 60,
    status: "completed",
  }];
  return state;
}

function rankedState(reverse: boolean): MockState {
  const state = createReviewFixtureState(NOW);
  const home = state.squads[0];
  const templateSquad = state.squads[1];
  const templateMatch = state.matches[0];
  if (!home || !templateSquad || !templateMatch) throw new Error("Missing ranked suggestion fixtures");

  const opponents = Array.from({ length: 8 }, (_, offset) => {
    const index = offset + 101;
    return {
      ...clone(templateSquad),
      id: `60000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      name: `Opponent ${index}`,
      handle: `opponent-${index}`,
      memberIds: [],
      createdBy: state.currentUserId,
      visibility: "public" as const,
      archivedAt: null,
      suspendedAt: null,
    };
  });
  const byIndex = (index: number) => {
    const opponent = opponents[index - 101];
    if (!opponent) throw new Error(`Missing opponent ${index}`);
    return opponent;
  };
  let matchIndex = 1;
  const matches: MockState["matches"] = [];
  const addHistory = (opponentIndex: number, latestEnd: string, count: number) => {
    for (let offset = 0; offset < count; offset += 1) {
      const opponent = byIndex(opponentIndex);
      const end = new Date(new Date(latestEnd).getTime() - offset * 24 * 60 * 60_000);
      matches.push({
        ...clone(templateMatch),
        id: `70000000-0000-4000-8000-${String(matchIndex).padStart(12, "0")}`,
        slug: `ranked-suggestion-${matchIndex++}`,
        squad: { id: home.id, name: home.name, crest: home.crest, timezone: home.timezone },
        awaySquad: { id: opponent.id, name: opponent.name, crest: opponent.crest, timezone: opponent.timezone },
        opponentResponse: { status: "accepted", respondedAt: "2026-09-01T00:00:00.000Z" },
        kickoffAt: new Date(end.getTime() - 60 * 60_000).toISOString(),
        durationMin: 60,
        status: "completed",
      });
    }
  };

  addHistory(101, "2026-09-13T12:00:00.000Z", 1);
  addHistory(102, "2026-09-13T11:00:00.000Z", 1);
  addHistory(103, "2026-09-13T10:00:00.000Z", 1);
  addHistory(104, "2026-09-13T10:00:00.000Z", 6);
  addHistory(105, "2026-09-13T08:00:00.000Z", 7);
  addHistory(106, "2026-09-13T08:00:00.000Z", 5);
  addHistory(107, "2026-09-13T09:00:00.000Z", 5);
  addHistory(108, "2026-09-13T09:00:00.000Z", 5);

  state.squads = [home, ...(reverse ? [...opponents].reverse() : opponents)];
  state.matches = reverse ? [...matches].reverse() : matches;
  return state;
}

function clockBoundaryState(): MockState {
  const state = rankedState(false);
  const home = state.squads.find((squad) => squad.id.endsWith("000001"));
  const exact = state.squads.find((squad) => squad.id.endsWith("000101"));
  const future = state.squads.find((squad) => squad.id.endsWith("000102"));
  const template = state.matches[0];
  if (!home || !exact || !future || !template) throw new Error("Missing clock-boundary fixtures");
  state.squads = [home, exact, future];
  const matchAt = (opponent: typeof exact, index: number, end: Date) => ({
    ...clone(template),
    id: `70000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    slug: `clock-boundary-${index}`,
    awaySquad: { id: opponent.id, name: opponent.name, crest: opponent.crest, timezone: opponent.timezone },
    kickoffAt: new Date(end.getTime() - 60 * 60_000).toISOString(),
  });
  state.matches = [
    matchAt(exact, 901, NOW),
    matchAt(future, 902, new Date(NOW.getTime() + 1)),
  ];
  return state;
}

describe("mock opponent suggestions", () => {
  it("matches an off-app typo against the same eligible public pool", async () => {
    const state = suggestionState();
    const home = state.squads[0]!;
    const away = state.squads[1]!;
    away.name = "Unatletico Madrid";
    away.handle = "unatletico-madrid";

    await expect(createMockApi(state).matchOffAppOpponentSuggestions(home.id, "Unathletico Madrid"))
      .resolves.toEqual([expect.objectContaining({ id: away.id, reason: "close" })]);
  });

  it("uses the fixture clock and labels verified history before discovery", async () => {
    const state = suggestionState();
    const home = state.squads[0]!;

    /**
     * **Asserts the ordering rule, not the fixture's size.** This pinned an exact two-element
     * array, which held only while the review fixture had two other squads in it. The demo world
     * carries three more public opponents, so the same correct answer became a five-element one and
     * the assertion failed on a count it never meant to test — found when the slice 4 line and this
     * one were first brought together.
     */
    const suggestions = await createMockApi(state).suggestSquadOpponents(home.id);
    expect(suggestions[0]).toMatchObject({ id: state.squads[1]!.id, reason: "recent" });
    expect(suggestions.filter((row) => row.reason === "recent")).toHaveLength(1);
    expect(suggestions.slice(1).every((row) => row.reason === "discover")).toBe(true);
    /**
     * By captured identity, not array position: the position moved when the demo world grew, and
     * the check silently began asserting a pre-existing demo squad instead of the fallback this
     * fixture deliberately adds.
     */
    expect(suggestions.map((row) => row.id)).toContain(ADDED_FALLBACK_ID);
    // Two squads sharing an id is an invalid world; every assertion above would pass over it.
    expect(new Set(suggestions.map((row) => row.id)).size).toBe(suggestions.length);
  });

  it.each([
    ["pending", (state: MockState) => {
      state.matches[0]!.opponentResponse = { status: "pending", respondedAt: null };
    }],
    ["cancelled", (state: MockState) => {
      state.matches[0]!.status = "cancelled";
    }],
    ["one millisecond before scheduled end", (state: MockState) => {
      state.matches[0]!.kickoffAt = "2026-09-13T11:00:00.001Z";
    }],
  ] as const)("keeps an eligible public opponent discover-only when its history is %s", async (_label, arrange) => {
    const state = suggestionState();
    const home = state.squads[0]!;
    const away = state.squads[1]!;
    arrange(state);

    const suggestions = await createMockApi(state).suggestSquadOpponents(home.id);
    expect(suggestions.find((row) => row.id === away.id)).toMatchObject({ reason: "discover" });
  });

  it.each(["visibility", "archivedAt", "suspendedAt"] as const)(
    "excludes an otherwise recent opponent whose %s is ineligible",
    async (field) => {
      const state = suggestionState();
      const home = state.squads[0]!;
      const away = state.squads[1]!;
      if (field === "visibility") away.visibility = "private";
      else away[field] = NOW.toISOString();

      const suggestions = await createMockApi(state).suggestSquadOpponents(home.id);
      expect(suggestions.some((row) => row.id === away.id)).toBe(false);
      expect(suggestions).toContainEqual(expect.objectContaining({
        id: state.squads[2]!.id,
        reason: "discover",
      }));
    },
  );

  it("counts an accepted matchup ending exactly at the fixture clock, but not one ending 1 ms later", async () => {
    const state = clockBoundaryState();
    const home = state.squads[0]!;
    expect((await createMockApi(state).suggestSquadOpponents(home.id)).map(({ id, reason }) => [id, reason]))
      .toEqual([
        [state.squads[1]!.id, "recent"],
        [state.squads[2]!.id, "discover"],
      ]);
  });

  it.each(["forward", "reverse"] as const)(
    "keeps the third-slot and frequent tie-breaks stable for %s fixture order",
    async (order) => {
      const state = rankedState(order === "reverse");
      const home = state.squads.find((squad) => squad.id === "60000000-0000-4000-8000-000000000001")!;
      expect((await createMockApi(state).suggestSquadOpponents(home.id)).map(({ id, reason }) => [id, reason]))
        .toEqual([
          ["60000000-0000-4000-8000-000000000101", "recent"],
          ["60000000-0000-4000-8000-000000000102", "recent"],
          ["60000000-0000-4000-8000-000000000103", "recent"],
          ["60000000-0000-4000-8000-000000000105", "frequent"],
          ["60000000-0000-4000-8000-000000000104", "frequent"],
          ["60000000-0000-4000-8000-000000000107", "frequent"],
        ]);
    },
  );

  it.each(["membership", "archived", "suspended"] as const)(
    "requires active-home authorization when %s is invalid",
    async (invalid) => {
      const state = suggestionState();
      const home = state.squads[0]!;
      if (invalid === "membership") {
        home.memberIds = home.memberIds.filter((id) => id !== state.currentUserId);
      } else if (invalid === "archived") {
        home.archivedAt = NOW.toISOString();
      } else {
        home.suspendedAt = NOW.toISOString();
      }

      await expect(createMockApi(state).suggestSquadOpponents(home.id))
        .rejects.toMatchObject({ code: "not_a_squad_member" });
    },
  );
});
