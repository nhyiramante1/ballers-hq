import { describe, expect, it } from "vitest";

import { saveLineupInput } from "../contract";
import { balanceLineup } from "../lineup";
import { countsAsConfirmed } from "../match-rules";
import { createFixtureState, createReviewFixtureState } from "./fixtures";
import { ApiClientError, createMockApi } from "./index";

function lockedAutoApi(currentRsvp?: "out", capAtCurrentRoster = false) {
  const state = createFixtureState();
  const match = state.matches.find((candidate) => candidate.status === "locked");
  if (!match) throw new Error("Missing locked fixture");
  match.teamMode = "auto";
  const current = match.players.find((player) => player.userId === state.currentUserId);
  if (!current) throw new Error("Missing current roster player");
  if (currentRsvp) current.rsvp = currentRsvp;
  if (capAtCurrentRoster) match.maxPlayers = match.players.filter(countsAsConfirmed).length;
  return { api: createMockApi(state), currentPlayerId: current.id, matchId: match.id };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code });
}

describe("mock lineup seam", () => {
  it.each(['host', 'owner', 'manager', 'member'] as const)('mirrors post-full-time authority for %s and records who edited', async role => {
    const state = createFixtureState();
    const match = state.matches.find(candidate => candidate.status === 'locked')!;
    const squad = state.squads.find(candidate => candidate.id === match.squad.id)!;
    match.hostId = role === 'host' ? state.currentUserId : state.players[1]!.id;
    squad.memberRoles = { ...squad.memberRoles, [state.currentUserId]: role === 'host' ? 'member' : role };
    match.status = 'completed';
    match.endedAt = new Date(state.now.getTime() - 3600000).toISOString();
    const deadline = new Date(Date.parse(match.endedAt) + 16 * 3600000);
    const api = createMockApi(state);
    if (role === 'member') {
      await expectCode(api.generateLineup(match.id, { expectedRevision: match.lineup.revision }), 'forbidden');
      await expectCode(api.saveLineup(match.id, { expectedRevision: match.lineup.revision, assignments: [] }), 'forbidden');
      return;
    }
    const generated = await api.generateLineup(match.id, { expectedRevision: match.lineup.revision });
    expect(generated.lineup.afterFullTimeEdit).toMatchObject({ at: state.now.toISOString() });
    expect(generated.lineup.afterFullTimeEdit?.displayName).not.toBe('Match controller');
    expect(generated.lineup.controllerEditingClosesAt).toBe(deadline.toISOString());
    const saved = await api.saveLineup(match.id, { expectedRevision: generated.lineup.revision, assignments: [], teamColours: { a: 'green', b: 'white' } });
    expect(saved.players.every(player => player.team === null)).toBe(true);
    expect(api.listLineupNotifications()).toHaveLength(0);
    await expectCode(api.saveLineup(match.id, { expectedRevision: generated.lineup.revision, assignments: [] }), 'lineup_conflict');
    api.advanceTo(new Date(deadline.getTime() - 1));
    await expect(api.generateLineup(match.id, { expectedRevision: saved.lineup.revision })).resolves.toBeDefined();
    api.advanceTo(deadline);
    await expectCode(api.generateLineup(match.id, { expectedRevision: saved.lineup.revision + 1 }), 'rsvp_closed');
  });

  it('rejects an early actual reveal even within the old grace window', async () => {
    const state = createFixtureState();
    const match = state.matches.find(candidate => candidate.status === 'locked')!;
    match.status = 'completed';
    match.endedAt = new Date(state.now.getTime() - 2 * 60000).toISOString();
    state.ratingsRevealedAt[match.id] = new Date(state.now.getTime() - 60000).toISOString();
    const api = createMockApi(state);
    await expectCode(api.generateLineup(match.id, { expectedRevision: match.lineup.revision }), 'rsvp_closed');
  });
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

  it("benches the latest confirmation and substitutes them in with one revision", async () => {
    const { api, currentPlayerId, matchId } = lockedAutoApi("out", true);
    const first = await api.generateLineup(matchId, { expectedRevision: 0 });

    const regenerated = await api.setRsvp(matchId, { rsvp: "in" });
    expect(regenerated.lineup.revision).toBe(first.lineup.revision + 1);
    const benched = regenerated.players.find((player) => player.id === currentPlayerId);
    expect(regenerated.players.filter((player) => player.team !== null)).toHaveLength(
      first.players.filter((player) => player.team !== null).length,
    );
    expect(benched).toMatchObject({ team: null, lineupSlot: null });

    const starter = regenerated.players.find((player) => player.team !== null && player.lineupSlot !== null);
    if (!starter?.team || !starter.lineupSlot) throw new Error("Missing starter");
    const assignments = regenerated.players.flatMap((player) =>
      player.team && player.lineupSlot && player.id !== starter.id
        ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
        : []);
    assignments.push({ playerId: currentPlayerId, team: starter.team, slot: starter.lineupSlot });
    const saved = await api.saveLineup(matchId, {
      expectedRevision: regenerated.lineup.revision,
      assignments,
    });

    expect(saved.lineup.revision).toBe(regenerated.lineup.revision + 1);
    expect(saved.players.find((player) => player.id === currentPlayerId)?.lineupSlot).toEqual(starter.lineupSlot);
    expect(saved.players.find((player) => player.id === starter.id)).toMatchObject({
      team: null,
      lineupSlot: null,
    });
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

  it("refills an existing seeded ordinary lineup on its first roster write", async () => {
    const state = createFixtureState();
    const match = state.matches.find((candidate) =>
      !candidate.awaySquad && candidate.opponentName == null && candidate.lineup.generatedAt !== null);
    if (!match) throw new Error("Missing seeded ordinary lineup");
    const current = match.players.find((player) => player.userId === state.currentUserId);
    if (!current) throw new Error("Missing current roster player");
    current.rsvp = "out";
    current.team = null;
    current.lineupSlot = null;
    const beforeRevision = match.lineup.revision;
    const api = createMockApi(state);

    const changed = await api.setRsvp(match.id, { rsvp: "in" });

    expect(changed.lineup.revision).toBe(beforeRevision + 1);
    expect(changed.players.find((player) => player.id === current.id)?.lineupSlot).not.toBeNull();
  });

  it("refills a seeded off-app side on its first roster write", async () => {
    const state = createReviewFixtureState();
    const match = state.matches.find((candidate) =>
      !candidate.awaySquad && candidate.opponentName != null && candidate.lineup.generatedAt !== null);
    if (!match) throw new Error("Missing seeded off-app lineup");
    match.maxPlayers = null;
    const current = match.players.find((player) => player.userId === state.currentUserId);
    if (!current) throw new Error("Missing current roster player");
    current.rsvp = "out";
    current.team = null;
    current.lineupSlot = null;
    const beforeRevision = match.lineup.revision;
    const api = createMockApi(state);

    const changed = await api.setRsvp(match.id, { rsvp: "in" });

    expect(changed.lineup.revision).toBe(beforeRevision + 1);
    expect(changed.players.find((player) => player.id === current.id)).toMatchObject({
      team: "a",
      lineupSlot: expect.any(Object),
    });
  });

  it("starts the provisional auto lineup on the first roster write", async () => {
    const state = createFixtureState();
    const filling = state.matches.find((match) => match.status === "filling");
    if (!filling) throw new Error("Missing filling fixture");
    filling.teamMode = "auto";
    expect(filling.lineup.generatedAt).toBeNull();
    const api = createMockApi(state);

    const started = await api.setRsvp(filling.id, { rsvp: "in" });

    expect(started.lineup).toMatchObject({ revision: 1, generated: true, isStale: false });
    expect(started.lineup.generatedAt).not.toBeNull();
    expect(started.players.filter(countsAsConfirmed).every((player) =>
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

  it("rejects an unconfirmed player in an otherwise valid slot", async () => {
    const { api, currentPlayerId, matchId } = lockedAutoApi("out");
    const generated = await api.generateLineup(matchId, { expectedRevision: 0 });
    const starter = generated.players.find((player) => player.team !== null && player.lineupSlot !== null);
    if (!starter?.team || !starter.lineupSlot) throw new Error("Missing starter");
    const assignments = generated.players.flatMap((player) =>
      player.team && player.lineupSlot && player.id !== starter.id
        ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
        : []);
    assignments.push({ playerId: currentPlayerId, team: starter.team, slot: starter.lineupSlot });

    await expectCode(api.saveLineup(matchId, {
      expectedRevision: generated.lineup.revision,
      assignments,
    }), "lineup_conflict");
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

  it.each([false,true])('slots controller additions with manual ownership and benches overflow (full=%s)',async full=>{
    const state=createFixtureState(),match=state.matches.find(row=>row.status==='locked')!;
    match.hostId=state.currentUserId;
    match.maxPlayers=full?match.players.filter(countsAsConfirmed).length:14;
    const api=createMockApi(state),generated=await api.generateLineup(match.id,{expectedRevision:match.lineup.revision});
    const before=generated.players.flatMap(player=>player.team && player.lineupSlot ? [{playerId:player.id,team:player.team,slot:player.lineupSlot}]:[]);
    const manual=await api.saveLineup(match.id,{expectedRevision:generated.lineup.revision,assignments:before});
    const added=await api.addPlayer(match.id,{name:'New keeper',preferredPosition:'gk'});
    expect(added.players.filter(player=>before.some(row=>row.playerId===player.id)).flatMap(player=>player.team && player.lineupSlot ? [{playerId:player.id,team:player.team,slot:player.lineupSlot}]:[])).toEqual(before);
    const newcomer=added.players.find(player=>player.displayName==='New keeper');
    expect(newcomer).toBeDefined();
    expect(newcomer?.team===null).toBe(full);
    expect(added.lineup).toMatchObject({generated:false,isStale:false,revision:manual.lineup.revision+1});
  });

});


it.each([false, true])('auto-places a coming-later arrival unless a controller saved them on the bench (manual=%s)', async manual => {
  const state = createFixtureState(), match = state.matches.find(row => row.status === 'locked')!;
  match.hostId = state.currentUserId;
  match.teamMode = 'auto';
  const incoming = match.players.find(row => row.userId === state.currentUserId)!;
  Object.assign(incoming, { arrangedArrivalAt: new Date(Date.parse(match.kickoffAt) + 20 * 60_000).toISOString(),
    checkedInAt: null, team: null, lineupSlot: null });
  const api = createMockApi(state);
  let detail = await api.generateLineup(match.id, { expectedRevision: match.lineup.revision });
  expect(detail.players.find(row => row.id === incoming.id)?.lineupSlot).toBeNull();
  const before = detail.players.filter(row => row.lineupSlot).map(row => ({ playerId: row.id, team: row.team!, slot: row.lineupSlot! }));
  if (manual) detail = await api.saveLineup(match.id, { expectedRevision: detail.lineup.revision, assignments: before });
  api.advanceTo(new Date(Date.parse(match.kickoffAt) + 20 * 60_000));
  await api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 });
  detail = await api.getMatch(match.id);
  expect(detail.players.find(row => row.id === incoming.id)?.lineupSlot === null).toBe(manual);
  expect(detail.players.find(row => row.id === incoming.id)?.checkedInAt).not.toBeNull();
  if (manual) expect(detail.players.filter(row => row.lineupSlot).map(row => ({ playerId: row.id, team: row.team!, slot: row.lineupSlot! }))).toEqual(before);
  expect(detail.lineup.isStale).toBe(false);
});


it('does not mistake an earlier placed confirmation for a controller bench when the player arranges a later arrival', async () => {
  const state = createFixtureState(), match = state.matches.find(row => row.status === 'locked')!;
  match.hostId = state.currentUserId; match.maxPlayers = 14;
  const incoming = match.players.find(row => row.userId === state.currentUserId)!;
  const api = createMockApi(state);
  const generated = await api.generateLineup(match.id, { expectedRevision: match.lineup.revision });
  const before = generated.players.flatMap(player => player.team && player.lineupSlot
    ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : []);
  await api.saveLineup(match.id, { expectedRevision: generated.lineup.revision, assignments: before });
  const eta = new Date(Date.parse(match.kickoffAt) + 20 * 60_000);
  const waiting = await api.setRsvp(match.id, { rsvp: 'in', arrangedArrivalAt: eta.toISOString() });
  expect(waiting.players.find(row => row.id === incoming.id)?.lineupSlot).toBeNull();
  api.advanceTo(eta);
  const arrived = await api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 });
  expect(arrived.players.find(row => row.id === incoming.id)?.lineupSlot).not.toBeNull();
  expect(arrived.players.flatMap(player => player.team && player.lineupSlot
    ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : []))
    .toEqual(expect.arrayContaining(before.filter(row => row.playerId !== incoming.id)));
});
