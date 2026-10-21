import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ApiClientError, createFixtureState, createMockApi } from "./index";

const input = {
  name: "North Training Ground",
  notes: "Use the east gate",
  pitchCount: 2,
  lat: 41,
  lng: -84,
  source: "pin" as const,
};

describe("squad venue mock parity", () => {
  it("creates, lists, and reports a squad-owned venue", async () => {
    const state = createFixtureState();
    const squad = state.squads[0]!;
    const api = createMockApi(state);

    const created = await api.createSquadVenue(squad.id, input);

    expect(created).toMatchObject({
      name: input.name, squadId: squad.id, addedByName: squad.name,
      notes: input.notes, pitchCount: 2, checkinRadiusM: 200,
    });
    await expect(api.listVenues()).resolves.toContainEqual(created);
    await expect(api.createModerationReport({
      targetType: "venue", targetId: created.id, category: "other", details: "Wrong pin",
    })).resolves.toMatchObject({ targetType: "venue", targetId: created.id, targetLabel: input.name });
  });

  it("keeps the nearby venue payload on the typed client error", async () => {
    const state = createFixtureState();
    const api = createMockApi(state);
    const existing = (await api.listVenues())[0]!;

    const promise = api.createSquadVenue(state.squads[0]!.id, {
      ...input, lat: existing.lat, lng: existing.lng,
    });

    await expect(promise).rejects.toMatchObject({
      code: "venue_nearby", details: { nearby: [expect.objectContaining({ id: existing.id })] },
    });
  });

  it("accepts ordinary members and managers", async () => {
    const memberState = createFixtureState();
    const memberSquad = memberState.squads[0]!;
    memberSquad.createdBy = memberState.players[1]!.id;
    memberSquad.memberRoles = { [memberState.currentUserId]: "member" };
    await expect(createMockApi(memberState).createSquadVenue(memberSquad.id, input))
      .resolves.toMatchObject({ squadId: memberSquad.id });

    const managerState = createFixtureState();
    const managerSquad = managerState.squads[0]!;
    managerSquad.createdBy = managerState.players[1]!.id;
    managerSquad.memberRoles = { [managerState.currentUserId]: "manager" };
    await expect(createMockApi(managerState).createSquadVenue(managerSquad.id, input))
      .resolves.toMatchObject({ squadId: managerSquad.id });
  });

  it("keeps the extended venue parseable by an old-client shape", async () => {
    const state = createFixtureState();
    const created = await createMockApi(state).createSquadVenue(state.squads[0]!.id, input);
    const oldVenueSchema = z.object({
      id: z.uuid(), name: z.string(), area: z.string(), lat: z.number(), lng: z.number(),
      checkinRadiusM: z.number().int().positive(),
    });

    expect(oldVenueSchema.parse(created)).toEqual({
      id: created.id, name: created.name, area: created.area,
      lat: created.lat, lng: created.lng, checkinRadiusM: created.checkinRadiusM,
    });
  });
});


it('keeps a removed pitch on existing matches and excludes it from new selections', async () => {
  const state = createFixtureState(), squad = state.squads[0]!, match = state.matches.find(row => row.squad.id === squad.id)!;
  const pitch = { ...match.venue, squadId: squad.id, addedByName: squad.name };
  const api = createMockApi(state, { squadVenues: [{ venue: pitch, addedBy: state.currentUserId }] });
  expect((await api.listSquadVenues(squad.id))[0]?.canRemove).toBe(true);
  await api.removeSquadVenue(squad.id, pitch.id);
  expect((await api.listVenues()).some(row => row.id === pitch.id)).toBe(false);
  expect((await api.getMatch(match.id)).venue.id).toBe(pitch.id);
});
