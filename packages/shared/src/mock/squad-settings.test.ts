import { describe, expect, it } from "vitest";
import { createMockApi, createReviewFixtureState } from "./index";
import { createSquadMatchInput, matchDetailSchema } from "../contract";

function fixture(viewer: "home" | "away" | "dual" | "neutral" = "home") {
  const state = createReviewFixtureState(new Date("2026-09-13T12:00:00Z"));
  const [host, homeMember, awayOwner, awayMember, dual, neutral] = state.players;
  const [home, away] = state.squads;
  const match = state.matches[0];
  const template = match?.players[0];
  if (!host || !homeMember || !awayOwner || !awayMember || !dual || !neutral || !home || !away || !match || !template) throw new Error("Incomplete local world");
  home.createdBy = host.id; away.createdBy = awayOwner.id;
  home.memberIds = [host.id, homeMember.id, dual.id, neutral.id];
  away.memberIds = [awayOwner.id, awayMember.id, dual.id, neutral.id];
  home.memberRoles = { [host.id]: "owner", [dual.id]: "manager" };
  away.memberRoles = { [awayOwner.id]: "owner", [dual.id]: "manager" };
  state.currentUserId = viewer === "home" ? host.id : viewer === "away" ? awayOwner.id : viewer === "dual" ? dual.id : neutral.id;
  match.squad = { id: home.id, name: home.name, timezone: home.timezone, crest: home.crest };
  match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
  match.hostId = host.id; match.status = "filling"; match.lockedAt = null; match.minPlayers = 10;
  match.kickoffAt = "2026-09-14T12:00:00Z"; match.teamMode = "auto";
  match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
  match.squadMatchSettings = { homeMinPlayers: 5, awayMinPlayers: 5, homeConfirmed: 2, awayConfirmed: 2,
    homeSharesLineup: true, awaySharesLineup: false, revision: 0 };
  match.lineup = { revision: 1, generatedAt: state.now.toISOString(), updatedAt: null, generated: true,
    isStale: false, teamColours: { a: "green", b: "white" }, sideSources: { home: "generated", away: "generated" } };
  match.players = [host, homeMember, awayOwner, awayMember].map((person, index) => ({ ...template,
    id: `70000000-0000-4000-8000-00000000000${index + 1}`, userId: person.id, displayName: person.displayName, squadId: index < 2 ? home.id : away.id,
    rsvp: "in", isVerified: true, source: "app", checkedInAt: null, attendance: "unknown",
    team: index < 2 ? "a" : "b", lineupSlot: { position: index < 2 ? "def" : "mid", ordinal: index % 2 + 1 },
  }));
  state.matches = [match];
  return { state, match, home, away, host, homeMember, awayOwner, awayMember, dual, api: createMockApi(state) };
}

describe("item 10 mock runtime parity", () => {
  it.each(["home", "away"] as const)("keeps %s controller movable beyond grace but closes at reveal; attendance still closes at plus 20", async side => {
    for (const minute of [19, 20, 24 * 60]) {
      const f = fixture(side);
      f.state.now = new Date(new Date(f.match.kickoffAt).getTime() + (f.match.durationMin + minute) * 60_000);
      const api = createMockApi(f.state);
      const squadId = side === "home" ? f.home.id : f.away.id;
      const detail = await api.getMatch(f.match.id, squadId);
      expect(detail.status).toBe("completed");
      expect(detail.viewer.canCheckIn).toBe(minute === 19);
      const assignments = detail.players.filter(player => player.squadId === squadId).flatMap(player =>
        player.team && player.lineupSlot ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : []);
      expect(assignments).toHaveLength(2);
      const save = api.saveSideLineup(f.match.id, { sideSquadId: squadId,
        expectedRevision: detail.lineup.revision, expectedSettingsRevision: detail.squadMatchSettings!.revision,
        assignments });
      if (minute < 24 * 60) await expect(save).resolves.toMatchObject({ lineup: { revision: detail.lineup.revision + 1 } });
      else await expect(save).rejects.toMatchObject({ code: "rsvp_closed" });
    }
  });
  it("absorbs a verified squad legacy waitlist into its persisted bench without changing order", async () => {
    const f = fixture("dual");
    const legacy = f.match.players.find(player => player.squadId === f.away.id)!;
    legacy.rsvp = "waitlist";
    legacy.rsvpAt = "2026-08-01T12:00:00.000Z";
    legacy.team = null;
    legacy.lineupSlot = null;
    const api = createMockApi(f.state);

    await api.addPlayer(f.match.id, { name: "Home addition", squadId: f.home.id });

    const detail = await api.getMatch(f.match.id, f.away.id);
    expect(detail.players.find(player => player.id === legacy.id))
      .toMatchObject({ squadId: f.away.id, rsvp: "in", rsvpAt: "2026-08-01T12:00:00.000Z" });
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])("projects every directional share pair %s/%s", async (homeShares, awayShares) => {
    for (const viewer of ["home", "away", "neutral"] as const) {
      const f = fixture(viewer);
      f.match.squadMatchSettings!.homeSharesLineup = homeShares;
      f.match.squadMatchSettings!.awaySharesLineup = awayShares;
      // createMockApi clones seed; mutate before constructing the tested API.
      const api = createMockApi(f.state);
      const detail = await api.getMatch(f.match.id);
      expect(await api.getMatchBySlug(f.match.slug)).toEqual(detail);
      expect(matchDetailSchema.safeParse(detail).success).toBe(true);
      expect(detail.viewer.viewerSquadId).toBe(viewer === "home" ? f.home.id : viewer === "away" ? f.away.id : null);
      for (const player of detail.players) {
        const visible = player.squadId === f.home.id ? viewer === "home" || homeShares : viewer === "away" || awayShares;
        expect(player.team !== null).toBe(visible);
        expect(player.lineupSlot !== null).toBe(visible);
        if (!visible) expect(player).toMatchObject({ preferredPositions: [], rating: null });
      }
      expect(detail.counts.confirmed).toBe(4);
      expect((await api.listMatches())[0]?.viewer.viewerSquadId).toBe(detail.viewer.viewerSquadId);
    }
  });

  it.each(["pending", "accepted", "declined", "post-kickoff"])("keeps durable away no-row identity at %s", async phase => {
    const f = fixture("away");
    f.match.players = f.match.players.filter(player => player.userId !== f.awayOwner.id);
    f.match.opponentResponse = { status: phase === "accepted" ? "accepted" : phase === "declined" ? "declined" : "pending", respondedAt: null };
    f.match.squadMatchSettings!.awayMinPlayers = phase === "accepted" ? 5 : null;
    if (phase === "post-kickoff") f.match.kickoffAt = f.state.now.toISOString();
    const detail = await createMockApi(f.state).getMatch(f.match.id);
    expect(detail.viewer.viewerSquadId).toBe(f.away.id);
    expect(detail.viewer.canRespondForAwaySquad).toBe(phase === "pending");
    expect(detail.players.some(player => player.userId === f.awayOwner.id)).toBe(false);
    if (phase === "post-kickoff") expect(detail.invitationState?.confirmation).toBe("unconfirmed");
  });

  it("requires authorized explicit context, preserving the roster default and identity", async () => {
    const f = fixture("home");
    f.away.memberIds.push(f.host.id); f.away.memberRoles![f.host.id] = "manager";
    const api = createMockApi(f.state);
    expect((await api.getMatch(f.match.id)).viewer.viewerSquadId).toBe(f.home.id);
    const selected = await api.getMatch(f.match.id, f.away.id);
    expect(selected.viewer.viewerSquadId).toBe(f.away.id);
    expect(selected.players.find(player => player.userId === f.host.id)?.squadId).toBe(f.home.id);
    await expect(api.getMatch(f.match.id, "70000000-0000-4000-8000-000000000099")).rejects.toMatchObject({ code: "forbidden" });
    const dual = fixture("dual");
    expect((await dual.api.getMatch(dual.match.id)).viewer).toMatchObject({ viewerSquadId: null, sideSelectionNeeded: true });
    await expect(fixture().api.generateSideLineup(f.match.id, { sideSquadId: f.away.id,
      expectedRevision: 1, expectedSettingsRevision: 0 })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("records one in-play notification for only the changed side and none for an unchanged save", async () => {
    const f = fixture("home");
    f.match.kickoffAt = new Date(f.state.now.getTime() - 10 * 60_000).toISOString();
    const api = createMockApi(f.state);
    const own = f.match.players.filter(player => player.squadId === f.home.id);
    const [first, second] = own;
    if (!first?.lineupSlot || !second?.lineupSlot) throw new Error("Missing home lineup");
    const assignments = [
      { playerId: first.id, team: "a" as const,
        slot: { position: first.lineupSlot.position, ordinal: second.lineupSlot.ordinal } },
      { playerId: second.id, team: "a" as const,
        slot: { position: second.lineupSlot.position, ordinal: first.lineupSlot.ordinal } },
    ];

    await api.saveSideLineup(f.match.id, { sideSquadId: f.home.id, expectedRevision: 1,
      expectedSettingsRevision: 0, assignments });
    expect(api.listLineupNotifications()).toEqual([{
      matchId: f.match.id,
      kind: "changed_in_play",
      userIds: [f.homeMember.id],
    }]);

    await api.saveSideLineup(f.match.id, { sideSquadId: f.home.id, expectedRevision: 2,
      expectedSettingsRevision: 0, assignments });
    expect(api.listLineupNotifications()).toHaveLength(1);
  });

  it("records the away side's first release independently from the home side", async () => {
    const f = fixture("away");
    f.match.lockedAt = f.state.now.toISOString();
    f.match.status = "locked";
    f.match.lineup.sideSources = { home: "generated", away: null };
    const away = f.match.players.filter(player => player.squadId === f.away.id);
    for (const player of away) {
      player.team = null;
      player.lineupSlot = null;
    }
    const api = createMockApi(f.state);
    const assignments = away.map((player, index) => ({
      playerId: player.id,
      team: "b" as const,
      slot: { position: index === 0 ? "gk" as const : "fwd" as const, ordinal: 1 },
    }));

    await api.saveSideLineup(f.match.id, { sideSquadId: f.away.id, expectedRevision: 1,
      expectedSettingsRevision: 0, assignments });

    expect(api.listLineupNotifications()).toEqual([{
      matchId: f.match.id,
      kind: "released",
      userIds: [f.awayMember.id],
    }]);
  });

  it.each(["home", "away"])("preserves manual %s while the other generated side grows", async side => {
    const f = fixture("dual");
    const own = side === "home" ? f.home : f.away;
    const other = side === "home" ? f.away : f.home;
    const team = side === "home" ? "a" as const : "b" as const;
    const ownPlayers = (await f.api.getMatch(f.match.id, own.id)).players.filter(player => player.squadId === own.id);
    const assignments = ownPlayers.map((player, index) => ({ playerId: player.id, team,
      slot: { position: index === 0 ? "gk" as const : "fwd" as const, ordinal: 1 } }));
    await f.api.saveSideLineup(f.match.id, { sideSquadId: own.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments });
    const before = (await f.api.getMatch(f.match.id, own.id)).players.filter(player => player.squadId === own.id).map(player => [player.id, player.team, player.lineupSlot]);
    await f.api.addPlayer(f.match.id, { name: "New confirmation", squadId: other.id });
    const after = await f.api.getMatch(f.match.id, own.id);
    expect(after.players.filter(player => player.squadId === own.id).map(player => [player.id, player.team, player.lineupSlot])).toEqual(before);
    const generated = await f.api.getMatch(f.match.id, other.id);
    expect(generated.players.find(player => player.displayName === "New confirmation"))
      .toMatchObject({ team: side === "home" ? "b" : "a" });
    expect(generated.players.find(player => player.displayName === "New confirmation")?.lineupSlot)
      .not.toBeNull();
    await expect(f.api.saveSideLineup(f.match.id, { sideSquadId: own.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments })).rejects.toMatchObject({ code: "lineup_conflict" });
  });

  it.each(["home", "away"] as const)("benches a new confirmation on the generated %s side without starting the opponent", async side => {
    const f = fixture(side);
    const generatedSquad = side === "home" ? f.home : f.away;
    const untouchedSquad = side === "home" ? f.away : f.home;
    f.match.lineup.sideSources = side === "home"
      ? { home: "generated", away: null } : { home: null, away: "generated" };
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    f.match.maxPlayers = 4;
    f.state.currentUserId = f.dual.id;
    for (const player of f.match.players.filter(player => player.squadId === untouchedSquad.id)) {
      player.team = null;
      player.lineupSlot = null;
    }
    const api = createMockApi(f.state);

    const refreshed = await api.addPlayer(f.match.id, { name: "New confirmation", squadId: generatedSquad.id });
    expect(refreshed.players.find(player => player.displayName === "New confirmation")).toMatchObject({
      team: null, lineupSlot: null,
    });
    expect(refreshed.players.filter(player => player.squadId === untouchedSquad.id)
      .every(player => player.team === null && player.lineupSlot === null)).toBe(true);
    expect(refreshed.lineup.sideSources).toEqual(side === "home"
      ? { home: "generated", away: null } : { home: null, away: "generated" });

    const unchanged = await api.addPlayer(f.match.id, { name: "Unstarted confirmation", squadId: untouchedSquad.id });
    // The generated side recorded its new bench at revision 2; adding to the unstarted opponent
    // must not create another revision.
    expect(unchanged.lineup.revision).toBe(2);
    expect(unchanged.players.find(player => player.displayName === "Unstarted confirmation"))
      .toMatchObject({ team: null, lineupSlot: null });
    expect(unchanged.lineup.sideSources).toEqual(side === "home"
      ? { home: "generated", away: null } : { home: null, away: "generated" });
  });

  it.each(["home", "away"] as const)("generates only the persisted %s side and returns the one-sided projection", async side => {
    const f = fixture(side);
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    f.match.lineup.sideSources = { home: "manual", away: "manual" };
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquad = side === "home" ? f.home : f.away;
    const otherSquad = side === "home" ? f.away : f.home;
    const team = side === "home" ? "a" : "b";
    const profile = f.state.players.find(player => player.id === actor.id)!;
    profile.lineupViewMode = "ours";
    profile.lineupViewRevision = 0;
    const untouched = f.match.players.filter(player => player.squadId === otherSquad.id)
      .map(player => [player.id, player.team, player.lineupSlot] as const);
    const api = createMockApi(f.state);

    const generated = await api.generateLineup(f.match.id, { expectedRevision: 1 });
    expect(generated.viewer.lineupView).toEqual({ mode: "ours",
      visibleHome: side === "home", visibleAway: side === "away" });
    expect(generated.players.filter(player => player.squadId === otherSquad.id)
      .every(player => player.team === null && player.lineupSlot === null)).toBe(true);
    expect(generated.players.filter(player => player.squadId === ownSquad.id)
      .every(player => player.team === team && player.lineupSlot !== null)).toBe(true);

    await api.updateAccountLineupView({ mode: "both", expectedPreferenceRevision: 0 });
    const both = await api.getMatch(f.match.id);
    expect(both.players.filter(player => player.squadId === otherSquad.id)
      .map(player => [player.id, player.team, player.lineupSlot] as const)).toEqual(untouched);
    expect(both.lineup.sideSources).toEqual(side === "home"
      ? { home: "generated", away: "manual" }
      : { home: "manual", away: "generated" });
  });

  it.each(["home", "away"] as const)("keeps the opposing %s lineup intact on a frozen Build 19 own-side save", async side => {
    const f = fixture(side);
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    const ownId = side === "home" ? f.home.id : f.away.id;
    const otherId = side === "home" ? f.away.id : f.home.id;
    const ownBench = f.match.players.filter(player => player.squadId === ownId).at(-1);
    const opposingBench = f.match.players.filter(player => player.squadId === otherId).at(-1);
    if (!ownBench || !opposingBench) throw new Error("Missing bench candidate");
    ownBench.team = null;
    ownBench.lineupSlot = null;
    opposingBench.team = null;
    opposingBench.lineupSlot = null;
    const api = createMockApi(f.state);
    const before = await api.getMatch(f.match.id);
    const assignments = before.players.flatMap(player =>
      player.squadId === ownId && player.team && player.lineupSlot ? [{
        playerId: player.id, team: player.team,
        slot: { position: "fwd" as const, ordinal: player.lineupSlot.ordinal },
      }] : []);

    const saved = await api.saveLineup(f.match.id, {
      expectedRevision: 1, assignments, teamColours: before.lineup.teamColours,
    });

    expect(saved.lineup.revision).toBe(2);
    expect(saved.lineup.sideSources).toEqual(side === "home"
      ? { home: "manual", away: "generated" } : { home: "generated", away: "manual" });
    expect(saved.players.filter(player => player.squadId === otherId))
      .toEqual(before.players.filter(player => player.squadId === otherId));
    expect(saved.players.find(player => player.id === opposingBench.id)).toMatchObject({
      team: null, lineupSlot: null,
    });
    expect(saved.players.find(player => player.id === ownBench.id)).toMatchObject({
      team: null, lineupSlot: null,
    });
  });

  it.each(["home", "away"] as const)("keeps the opposing %s lineup intact on a Build 18 save", async side => {
    const f = fixture(side);
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    const ownId = side === "home" ? f.home.id : f.away.id;
    const otherId = side === "home" ? f.away.id : f.home.id;
    const opposingBench = f.match.players.filter(player => player.squadId === otherId).at(-1);
    if (!opposingBench) throw new Error("Missing opposing bench candidate");
    opposingBench.team = null;
    opposingBench.lineupSlot = null;
    const api = createMockApi(f.state);
    const before = await api.getMatch(f.match.id);
    const assignments = before.players.flatMap(player => player.team && player.lineupSlot ? [{
      playerId: player.id, team: player.team, slot:
        player.squadId === ownId ? { position: "fwd" as const, ordinal: player.lineupSlot.ordinal }
          : player.lineupSlot,
    }] : []);
    const input = { expectedRevision: 1, assignments, teamColours: before.lineup.teamColours };
    const saved = await api.saveLineup(f.match.id, input);
    expect(saved.lineup.revision).toBe(2);
    expect(saved.lineup.sideSources).toEqual(side === "home"
      ? { home: "manual", away: "generated" } : { home: "generated", away: "manual" });
    expect(saved.players.filter(player => player.squadId === otherId)).toEqual(before.players.filter(player => player.squadId === otherId));
    expect(saved.players.find(player => player.id === opposingBench.id)).toMatchObject({
      team: null, lineupSlot: null,
    });
    await expect(api.saveLineup(f.match.id, { ...input, expectedRevision: 2,
      assignments: assignments.map(row => {
        const opponent = before.players.find(player => player.id === row.playerId && player.squadId === otherId);
        return opponent ? { ...row, slot: {
          position: opponent.lineupSlot?.position === "gk" ? "fwd" as const : "gk" as const,
          ordinal: 1,
        } } : row;
      }) }))
      .rejects.toMatchObject({ code: "lineup_conflict" });
    expect((await api.getMatch(f.match.id)).lineup.revision).toBe(2);
  });

  it.each(["home", "away"] as const)("generates the controlled %s side without an actor roster row", async side => {
    const f = fixture(side);
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquadId = side === "home" ? f.home.id : f.away.id;
    const otherSquadId = side === "home" ? f.away.id : f.home.id;
    f.match.players = f.match.players.filter(player => player.userId !== actor.id);
    const ownBefore = f.match.players.filter(player => player.squadId === ownSquadId);
    const otherBefore = f.match.players.filter(player => player.squadId === otherSquadId)
      .map(player => [player.id, player.team, player.lineupSlot] as const);
    expect(ownBefore).toHaveLength(1);
    expect(otherBefore).toHaveLength(2);
    const api = createMockApi(f.state);

    const generated = await api.generateLineup(f.match.id, { expectedRevision: 1 });
    expect(generated.viewer.viewerSquadId).toBe(ownSquadId);
    expect(generated.players.filter(player => player.squadId === ownSquadId)).toMatchObject([
      { team: side === "home" ? "a" : "b", lineupSlot: expect.any(Object) },
    ]);
    const stored = await api.getMatch(f.match.id, ownSquadId);
    expect(stored.players.filter(player => player.squadId === otherSquadId)
      .map(player => [player.id, player.team, player.lineupSlot] as const)).toEqual(otherBefore);
  });

  it("does not generate for a dual controller until a side is selected", async () => {
    const f = fixture("dual");
    f.match.squadMatchSettings!.homeSharesLineup = true;
    f.match.squadMatchSettings!.awaySharesLineup = true;
    const api = createMockApi(f.state);
    const before = f.match.players.map(player => [player.id, player.team, player.lineupSlot] as const);
    await expect(api.generateLineup(f.match.id, { expectedRevision: 1 })).rejects.toMatchObject({ code: "forbidden" });
    const after = await api.getMatch(f.match.id, f.home.id);
    expect(after.lineup.revision).toBe(1);
    expect(after.players.map(player => [player.id, player.team, player.lineupSlot] as const)).toEqual(before);
  });

  it("does not let a roster-side read default choose for a dual controller's legacy generation", async () => {
    const f = fixture("home");
    f.away.memberIds.push(f.host.id);
    f.away.memberRoles![f.host.id] = "manager";
    f.match.squadMatchSettings!.awaySharesLineup = true;
    const api = createMockApi(f.state);
    const before = f.match.players.map(player => [player.id, player.team, player.lineupSlot] as const);
    await expect(api.generateLineup(f.match.id, { expectedRevision: 1 })).rejects.toMatchObject({ code: "forbidden" });
    const after = await api.getMatch(f.match.id);
    expect(after.lineup.revision).toBe(1);
    expect(after.players.map(player => [player.id, player.team, player.lineupSlot] as const)).toEqual(before);
  });

  it("uses write authority rather than a readable pre-acceptance away context for legacy generation", async () => {
    const f = fixture("away");
    f.match.opponentResponse = { status: "pending", respondedAt: null };
    f.match.squadMatchSettings!.awayMinPlayers = null;
    const api = createMockApi(f.state);
    const before = f.match.players.map(player => [player.id, player.team, player.lineupSlot] as const);
    await expect(api.generateLineup(f.match.id, { expectedRevision: 1 })).rejects.toMatchObject({ code: "forbidden" });
    const after = await api.getMatch(f.match.id);
    expect(after.lineup.revision).toBe(1);
    expect(after.players.map(player => [player.id, player.team, player.lineupSlot] as const)).toEqual(before);
  });

  it("persists account/explicit/reset choices with a durable revision and no authority grant", async () => {
    const f = fixture();
    expect((await f.api.getMatch(f.match.id)).lineup.preference).toEqual({ accountMode: "both", overrideMode: null, revision: 0 });
    await f.api.updateMatchLineupView(f.match.id, { sideSquadId: f.home.id, mode: "both", expectedPreferenceRevision: 0 });
    await f.api.updateAccountLineupView({ mode: "ours", expectedPreferenceRevision: 1 });
    expect((await f.api.getMatch(f.match.id)).lineup.preference).toEqual({ accountMode: "ours", overrideMode: "both", revision: 2 });
    expect((await f.api.getMatch(f.match.id)).lineup.view?.mode).toBe("ours");
    expect((await f.api.listMatches())[0]?.viewer).toMatchObject({
      lineupView: (await f.api.getMatch(f.match.id)).lineup.view, lineupPreferenceRevision: 2,
    });
    await f.api.updateMatchLineupView(f.match.id, { sideSquadId: f.home.id, mode: null, expectedPreferenceRevision: 2 });
    expect((await f.api.getMatch(f.match.id)).lineup.preference?.overrideMode).toBeNull();
    expect((await f.api.listMatches())[0]?.viewer.lineupPreferenceRevision).toBe(3);
    await expect(f.api.updateMatchLineupView(f.match.id, { sideSquadId: f.home.id, mode: "both", expectedPreferenceRevision: 0 })).rejects.toMatchObject({ code: "lineup_conflict" });
    await expect(f.api.updateMatchLineupView(f.match.id, { sideSquadId: f.away.id, mode: "ours", expectedPreferenceRevision: 3 })).rejects.toMatchObject({ code: "forbidden" });
    expect(await f.api.getPlayer(f.host.id)).not.toHaveProperty("lineupViewMode");
    expect(await f.api.getPlayer(f.host.id)).not.toHaveProperty("lineupViewRevision");
    expect((await f.api.me()).supportsSquadMatchSettings).toBe(true);
  });

  it("requires new creation numbers and explicit feasible away consent, retaining legacy bodies only on old rows", async () => {
    const f = fixture("away");
    f.match.opponentResponse = { status: "pending", respondedAt: null };
    f.match.squadMatchSettings!.awayMinPlayers = null; f.match.maxPlayers = 7;
    const api = createMockApi(f.state);
    await expect(api.acceptSquadMatch(f.match.id)).rejects.toMatchObject({ code: "validation_failed" });
    await expect(api.acceptSquadMatch(f.match.id, { awayMinPlayers: 3 })).rejects.toMatchObject({ code: "validation_failed" });
    expect((await api.getMatch(f.match.id)).opponentResponse?.status).toBe("pending");
    expect((await api.acceptSquadMatch(f.match.id, { awayMinPlayers: 2 })).minPlayers).toBe(7);
    const body = { homeSquadId: f.home.id, awaySquadId: f.away.id, venueId: f.match.venue.id, kickoffAt: f.match.kickoffAt, minPlayers: 5 };
    expect(createSquadMatchInput.safeParse(body).success).toBe(false);
    const legacy = fixture("away"); legacy.match.squadMatchSettings = null;
    legacy.match.opponentResponse = { status: "pending", respondedAt: null };
    expect((await createMockApi(legacy.state).acceptSquadMatch(legacy.match.id)).opponentResponse?.status).toBe("accepted");
  });

  it("redacts an unavailable unanswered away roster without losing canonical side identity", async () => {
    const f = fixture();
    f.match.opponentResponse = { status: "pending", respondedAt: null };
    f.match.squadMatchSettings!.awayMinPlayers = null;
    f.match.kickoffAt = "2026-09-13T10:00:00Z";
    f.away.suspendedAt = f.state.now.toISOString();
    expect(f.match.players.filter(player => player.squadId === f.away.id).every(player => player.lineupSlot !== null)).toBe(true);
    const api = createMockApi(f.state);
    for (const detail of [await api.getMatch(f.match.id), await api.getMatchBySlug(f.match.slug)]) {
      expect(detail.awaySquad).toBeNull();
      expect(detail.viewer.viewerSquadId).toBe(f.home.id);
      expect(detail.invitationState?.confirmation).toBe("unconfirmed");
      expect(detail.players.filter(player => player.squadId === f.away.id)).toHaveLength(2);
      expect(detail.players.filter(player => player.squadId === f.away.id)
        .every(player => player.team === null && player.lineupSlot === null)).toBe(true);
      expect(detail.squadMatchSettings?.awayConfirmed).toBe(2);
    }
    await api.setMatchNotPlayed(f.match.id);
    const repeated = await api.setMatchNotPlayed(f.match.id);
    expect(repeated.players.filter(player => player.squadId === f.away.id)
      .every(player => player.lineupSlot === null)).toBe(true);
    expect(repeated.viewer.viewerSquadId).toBe(f.home.id);
    const accepted = fixture();
    accepted.away.suspendedAt = accepted.state.now.toISOString();
    accepted.match.kickoffAt = "2026-09-13T10:00:00Z";
    await expect(createMockApi(accepted.state).getMatch(accepted.match.id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("keeps the account preference writer usable as a detached adapter method", async () => {
    const f = fixture();
    const update = f.api.updateAccountLineupView;
    expect(await update({ mode: "ours", expectedPreferenceRevision: 0 }))
      .toMatchObject({ lineupViewMode: "ours", lineupViewRevision: 1 });
  });

  it.each([[-1, "filling", false], [0, "live", false], [90 * 60_000 - 1, "live", false],
    [90 * 60_000, "completed", true], [(90 + 24 * 60) * 60_000, "completed", false]] as const)
    ("uses derived unanswered lifecycle for reads and rating writes at offset %s", async (offset, status, canRate) => {
      const f = fixture();
      f.match.kickoffAt = f.state.now.toISOString();
      f.match.durationMin = 90;
      f.match.opponentResponse = { status: "pending", respondedAt: null };
      f.match.squadMatchSettings!.awayMinPlayers = null;
      f.match.players = f.match.players.filter(player => player.squadId === f.home.id)
        .map(player => ({ ...player, checkedInAt: f.state.now.toISOString(), attendance: "present" }));
      const target = f.match.players.find(player => player.userId === f.homeMember.id)!;
      expect(f.match.players.every(player => player.checkedInAt !== null)).toBe(true);
      f.state.now = new Date(f.state.now.getTime() + offset);
      const api = createMockApi(f.state);
      const detail = await api.getMatch(f.match.id);
      expect(detail.status).toBe(status);
      expect(detail.viewer.canRate).toBe(canRate);
      expect(detail.invitationState?.confirmation).toBe(offset < 0 ? "pending" : "unconfirmed");
      if (canRate) {
        expect(await api.ratePlayer(f.match.id, target.id, { stars: 4 })).toMatchObject({ playerId: target.id, stars: 4 });
        expect((await api.getMatch(f.match.id)).viewer.ratingsGiven).toHaveLength(1);
      } else await expect(api.ratePlayer(f.match.id, target.id, { stars: 4 })).rejects.toMatchObject({ code: "rsvp_closed" });
    });

  it("closes mock check-in at the same exact grace deadline as the database service", async () => {
    const f = fixture();
    f.match.kickoffAt = "2026-09-13T10:30:00Z"; f.match.durationMin = 90;
    f.state.now = new Date("2026-09-13T12:20:00Z");
    const api = createMockApi(f.state);
    const input = { lat: f.match.venue.lat, lng: f.match.venue.lng, accuracyM: 1 };
    expect((await api.getMatch(f.match.id)).viewer.canCheckIn).toBe(false);
    await expect(api.checkIn(f.match.id, input)).rejects.toMatchObject({ code: "outside_checkin_window" });
    f.state.now = new Date(f.state.now.getTime() - 1);
    expect((await createMockApi(f.state).checkIn(f.match.id, input)).viewer.hasCheckedIn).toBe(true);
  });

  it.each(['home','away'] as const)('extends a manual %s side without moving its existing players or the opponent',async side=>{
    const f=fixture(side),own=side==='home'?f.home:f.away,other=side==='home'?f.away:f.home;
    const team=side==='home'?'a' as const:'b' as const;
    f.match.maxPlayers=6;
    f.match.squadMatchSettings!.homeSharesLineup=true;
    f.match.squadMatchSettings!.awaySharesLineup=true;
    const api=createMockApi(f.state);
    const assignments=f.match.players.filter(player=>player.squadId===own.id).map((player,index)=>({playerId:player.id,team,slot:{position:'def' as const,ordinal:index+1}}));
    const saved=await api.saveSideLineup(f.match.id,{sideSquadId:own.id,expectedRevision:1,expectedSettingsRevision:0,assignments});
    const oldPositions=saved.players.flatMap(player=>player.team && player.lineupSlot ? [{playerId:player.id,team:player.team,slot:player.lineupSlot}]:[]);
    const added=await api.addPlayer(f.match.id,{name:'New keeper',squadId:own.id,preferredPosition:'gk'});
    const positions=added.players.flatMap(player=>player.team && player.lineupSlot ? [{playerId:player.id,team:player.team,slot:player.lineupSlot}]:[]);
    expect(positions).toHaveLength(oldPositions.length+1);
    expect(positions).toEqual(expect.arrayContaining(oldPositions));
    expect(added.players.find(player=>player.displayName==='New keeper')).toMatchObject({squadId:own.id,team,lineupSlot:{position:'gk',ordinal:1}});
    const overflow=await api.addPlayer(f.match.id,{name:'Overflow',squadId:own.id});
    expect(overflow.players.find(player=>player.displayName==='Overflow')).toMatchObject({team:null,lineupSlot:null});
    expect(overflow.lineup.isStale).toBe(false);
    expect(overflow.players.filter(player=>player.squadId===other.id).map(player=>[player.id,player.team,player.lineupSlot]))
      .toEqual(saved.players.filter(player=>player.squadId===other.id).map(player=>[player.id,player.team,player.lineupSlot]));
  });

});
