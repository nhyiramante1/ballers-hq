import { describe, expect, it } from "vitest";

import { createMockApi, createReviewFixtureState, type MockState } from "./index";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function suggestionState(): MockState {
  const state = createReviewFixtureState(new Date("2026-09-13T12:00:00.000Z"));
  const home = state.squads[0];
  const away = state.squads[1];
  const template = state.matches[0];
  if (!home || !away || !template) throw new Error("Missing review suggestion fixtures");
  state.squads.push({
    ...clone(away),
    id: "60000000-0000-4000-8000-000000000003",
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

describe("mock opponent suggestions", () => {
  it("uses the fixture clock and labels verified history before discovery", async () => {
    const state = suggestionState();
    const home = state.squads[0]!;

    await expect(createMockApi(state).suggestSquadOpponents(home.id)).resolves.toMatchObject([
      { id: state.squads[1]!.id, reason: "recent" },
      { id: state.squads[2]!.id, reason: "discover" },
    ]);
  });

  it("does not treat pending, future, cancelled, or currently private opponents as history", async () => {
    const state = suggestionState();
    const home = state.squads[0]!;
    const away = state.squads[1]!;
    const accepted = state.matches[0]!;
    state.matches = [
      { ...clone(accepted), id: "70000000-0000-4000-8000-000000000002", opponentResponse: { status: "pending", respondedAt: null } },
      { ...clone(accepted), id: "70000000-0000-4000-8000-000000000003", kickoffAt: "2026-09-14T12:00:00.000Z" },
      { ...clone(accepted), id: "70000000-0000-4000-8000-000000000004", status: "cancelled" },
    ];
    away.visibility = "private";

    const suggestions = await createMockApi(state).suggestSquadOpponents(home.id);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({ id: state.squads[2]!.id, reason: "discover" });
  });

  it("requires membership in the selected active home squad", async () => {
    const state = suggestionState();
    const home = state.squads[0]!;
    home.memberIds = home.memberIds.filter((id) => id !== state.currentUserId);

    await expect(createMockApi(state).suggestSquadOpponents(home.id))
      .rejects.toMatchObject({ code: "not_a_squad_member" });
  });
});
