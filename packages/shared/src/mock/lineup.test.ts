import { describe, expect, it } from "vitest";

import { saveLineupInput } from "../contract";
import { createFixtureState } from "./fixtures";
import { ApiClientError, createMockApi } from "./index";

function lockedAutoApi() {
  const state = createFixtureState();
  const match = state.matches.find((candidate) => candidate.status === "locked");
  if (!match) throw new Error("Missing locked fixture");
  match.teamMode = "auto";
  return { api: createMockApi(state), matchId: match.id };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code });
}

describe("mock lineup seam", () => {
  it("generates a complete saved proposal and advances the revision", async () => {
    const { api, matchId } = lockedAutoApi();
    const result = await api.generateLineup(matchId, { expectedRevision: 0 });
    const eligible = result.players.filter((player) => player.isVerified && ["in", "conditional"].includes(player.rsvp));

    expect(result.lineup).toMatchObject({ revision: 1, isStale: false });
    expect(result.lineup.generatedAt).not.toBeNull();
    expect(eligible.every((player) => player.team !== null && player.lineupSlot !== null)).toBe(true);
  });

  it("saves a complete host adjustment and rejects an old revision", async () => {
    const { api, matchId } = lockedAutoApi();
    const generated = await api.generateLineup(matchId, { expectedRevision: 0 });
    const assignments = generated.players.flatMap((player) =>
      player.team && player.lineupSlot
        ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
        : []);
    const saved = await api.saveLineup(matchId, {
      expectedRevision: generated.lineup.revision,
      assignments,
    });
    expect(saved.lineup.revision).toBe(2);
    await expectCode(api.saveLineup(matchId, {
      expectedRevision: generated.lineup.revision,
      assignments,
    }), "lineup_conflict");
  });

  it("refuses generation before lock or when auto teams were not selected", async () => {
    const state = createFixtureState();
    const filling = state.matches.find((match) => match.status === "filling");
    const locked = state.matches.find((match) => match.status === "locked");
    if (!filling || !locked) throw new Error("Missing fixtures");
    filling.teamMode = "auto";
    const api = createMockApi(state);

    await expectCode(api.generateLineup(filling.id, { expectedRevision: 0 }), "validation_failed");
    await expectCode(api.generateLineup(locked.id, { expectedRevision: 0 }), "validation_failed");
  });

  it("rejects duplicate players and duplicate slots at the contract boundary", () => {
    const assignment = {
      playerId: "10000000-0000-4000-8000-000000000001",
      team: "a" as const,
      slot: { position: "gk" as const, ordinal: 1 },
    };
    expect(saveLineupInput.safeParse({ expectedRevision: 0, assignments: [assignment, assignment] }).success)
      .toBe(false);
  });

  it("uses a stable domain error object", async () => {
    const { api, matchId } = lockedAutoApi();
    await api.generateLineup(matchId, { expectedRevision: 0 });
    try {
      await api.saveLineup(matchId, { expectedRevision: 0, assignments: [] });
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
    }
  });

  it("does not let a stale Generate overwrite a newer host edit", async () => {
    const { api, matchId } = lockedAutoApi();
    const generated = await api.generateLineup(matchId, { expectedRevision: 0 });
    const assignments = generated.players.flatMap((player) =>
      player.team && player.lineupSlot
        ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
        : []);
    await api.saveLineup(matchId, { expectedRevision: 1, assignments });

    await expectCode(api.generateLineup(matchId, { expectedRevision: 1 }), "lineup_conflict");
  });

  it("matches production by refusing a save before initial generation", async () => {
    const { api, matchId } = lockedAutoApi();
    await expectCode(api.saveLineup(matchId, { expectedRevision: 0, assignments: [] }), "validation_failed");
  });
});
