import { describe, expect, it } from "vitest";
import { createFixtureState, createMockApi } from "./index";

describe("mock account mode", () => {
  it("defaults existing accounts to playing mode without advertising an unavailable switch", async () => {
    const api = createMockApi();
    await expect(api.me()).resolves.toMatchObject({ appMode: "playing", canOrganize: false });
  });

  it("refuses organising mode until the account owns an organiser fixture", async () => {
    const api = createMockApi();
    await expect(api.updateProfile({ appMode: "organizing" }))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("persists an eligible switch and filters the match list to organiser fixtures", async () => {
    const state = createFixtureState();
    const fixture = state.matches[0];
    const ordinary = state.matches[1];
    if (!fixture || !ordinary) throw new Error("fixture state needs two matches");
    fixture.organizerId = state.currentUserId;
    fixture.players = fixture.players.filter(player => player.userId !== state.currentUserId);
    ordinary.organizerId = null;
    const api = createMockApi(state);

    await expect(api.updateProfile({ appMode: "organizing" }))
      .resolves.toMatchObject({ appMode: "organizing", canOrganize: true });
    await expect(api.listMatches()).resolves.toEqual([
      expect.objectContaining({ id: fixture.id }),
    ]);
  });

  it("keeps private mode state off public player projections", async () => {
    const state = createFixtureState();
    state.players[0]!.appMode = "organizing";
    const api = createMockApi(state);
    expect(await api.getPlayer(state.players[0]!.id)).not.toHaveProperty("appMode");
  });
});
