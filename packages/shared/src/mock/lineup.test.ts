import { describe, expect, it } from "vitest";

import { saveLineupInput } from "../contract";
import { balanceLineup } from "../lineup";
import { countsAsConfirmed } from "../match-rules";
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
    expect(result.lineup.generated).toBe(true);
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
      teamColours: { a: "blue", b: "yellow" },
    });
    expect(saved.lineup.revision).toBe(2);
    expect(saved.lineup.generated).toBe(false);
    expect(saved.teamMode).toBe("auto");
    expect(saved.lineup.teamColours).toEqual({ a: "blue", b: "yellow" });
    await expectCode(api.saveLineup(matchId, {
      expectedRevision: generated.lineup.revision,
      assignments,
    }), "lineup_conflict");
  });

  it("allows a provisional lineup before lock without rewriting a locked match's standing intent", async () => {
    const state = createFixtureState();
    const filling = state.matches.find((match) => match.status === "filling");
    const locked = state.matches.find((match) => match.status === "locked");
    if (!filling || !locked) throw new Error("Missing fixtures");
    filling.teamMode = "auto";
    const api = createMockApi(state);

    const provisional = await api.generateLineup(filling.id, { expectedRevision: 0 });
    expect(provisional.lineup).toMatchObject({ revision: 1, isStale: false });
    expect(provisional.lockedAt).toBeNull();
    const generated = await api.generateLineup(locked.id, { expectedRevision: 0 });
    expect(generated.teamMode).toBe("none");
    expect(generated.lineup.generated).toBe(true);
  });

  it("keeps a started automatic proposal current while the match is unlocked", async () => {
    const state = createFixtureState();
    const filling = state.matches.find((match) => match.status === "filling");
    if (!filling) throw new Error("Missing filling fixture");
    filling.teamMode = "auto";
    const api = createMockApi(state);

    const generated = await api.generateLineup(filling.id, { expectedRevision: 0 });
    const changed = await api.setRsvp(filling.id, { rsvp: "out" });

    expect(changed.lineup.revision).toBe(generated.lineup.revision + 1);
    expect(changed.lineup.isStale).toBe(false);
    expect(changed.players.filter(countsAsConfirmed).every((player) =>
      player.team !== null && player.lineupSlot !== null)).toBe(true);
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

  it("starts a manual lineup directly from the locked roster", async () => {
    const state = createFixtureState();
    const match = state.matches.find((candidate) => candidate.status === "locked");
    if (!match) throw new Error("Missing locked fixture");
    const api = createMockApi(state);
    const assignments = balanceLineup(match.players.filter(countsAsConfirmed).map((player) => ({
      playerId: player.id,
      rating: player.rating ?? null,
      positions: [],
    })));
    const saved = await api.saveLineup(match.id, { expectedRevision: 0, assignments });
    expect(saved.lineup.generatedAt).not.toBeNull();
    expect(saved.lineup.generated).toBe(false);
    expect(saved.teamMode).toBe("none");
  });
});
