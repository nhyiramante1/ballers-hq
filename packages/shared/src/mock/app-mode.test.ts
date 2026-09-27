import { describe, expect, it } from "vitest";
import { myProfileSchema } from "../contract";
import { createFixtureState, createMockApi } from "./index";

describe("mock account mode", () => {
  it("offers either mode until the account makes its first explicit choice", async () => {
    const api = createMockApi();
    await expect(api.me()).resolves.toMatchObject({
      appMode: "playing", appModeChosen: false, canOrganize: true,
    });
    const first = await api.updateProfile({ appMode: "playing" });
    expect(first).toMatchObject({ appMode: "playing", appModeChosen: true, canOrganize: true });
    const legacy = { ...first } as Record<string, unknown>;
    delete legacy["appModeChosen"];
    expect(myProfileSchema.parse(legacy).appModeChosen).toBe(true);
  });

  it("persists an organising choice once and filters the match list to organiser fixtures", async () => {
    const state = createFixtureState();
    const fixture = state.matches[0];
    const ordinary = state.matches[1];
    if (!fixture || !ordinary) throw new Error("fixture state needs two matches");
    fixture.organizerId = state.currentUserId;
    fixture.players = fixture.players.filter(player => player.userId !== state.currentUserId);
    ordinary.organizerId = null;
    const api = createMockApi(state);

    await expect(api.updateProfile({ appMode: "organizing" }))
      .resolves.toMatchObject({ appMode: "organizing", appModeChosen: true, canOrganize: true });
    const chosenAt = state.players.find(player => player.id === state.currentUserId)?.appModeChosenAt;
    await api.updateProfile({ appMode: "playing" });
    expect(state.players.find(player => player.id === state.currentUserId)?.appModeChosenAt).toBe(chosenAt);
    await api.updateProfile({ appMode: "organizing" });
    await expect(api.listMatches()).resolves.toEqual([
      expect.objectContaining({ id: fixture.id }),
    ]);
  });

  it("keeps private mode state off public player projections", async () => {
    const state = createFixtureState();
    state.players[0]!.appMode = "organizing";
    state.players[0]!.appModeChosenAt = state.now.toISOString();
    const api = createMockApi(state);
    expect(await api.getPlayer(state.players[0]!.id)).not.toHaveProperty("appMode");
    expect(await api.getPlayer(state.players[0]!.id)).not.toHaveProperty("appModeChosen");
    expect(await api.getPlayer(state.players[0]!.id)).not.toHaveProperty("appModeChosenAt");
  });
});
