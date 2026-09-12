import { describe, expect, it } from "vitest";

import {
  addPlayerInput,
  createSquadMatchInput,
  guestTapInInput,
  matchDetailSchema,
  matchSummarySchema,
  publicMatchSchema,
  rsvpInput,
} from "./contract";
import { TEAM_MODE } from "./types";
import { createMockApi, createReviewFixtureState } from "./mock";

const HOME_ID = "60000000-0000-4000-8000-000000000001";
const AWAY_ID = "60000000-0000-4000-8000-000000000002";

describe("squad-vs-squad additive contract", () => {
  it("defaults every new response field for an older ordinary-match payload", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const legacyDetail = state.matches[0];
    if (!legacyDetail) throw new Error("Missing fixture match");

    const parsedDetail = matchDetailSchema.parse(legacyDetail);
    expect(parsedDetail).toMatchObject({
      awaySquad: null,
      opponentResponse: null,
      viewer: {
        canManageMatch: false,
        canRespondForAwaySquad: false,
        canConvertToInSquad: false,
      },
    });
    expect(parsedDetail.players.every((player) => player.squadId === null)).toBe(true);

    const publicPayload = await createMockApi(state).getPublicMatch(legacyDetail.slug);
    const { guestSquadChoices: _omitted, ...legacyPublic } = publicPayload;
    expect(publicMatchSchema.parse(legacyPublic).guestSquadChoices).toEqual([]);
  });

  it("carries an accepted opponent and immutable roster sides without changing team mode", () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const detail = state.matches[0];
    const away = state.squads.find((squad) => squad.id === AWAY_ID);
    if (!detail || !away) throw new Error("Missing squad fixture");
    detail.awaySquad = {
      id: away.id,
      name: away.name,
      timezone: away.timezone,
      crest: away.crest,
    };
    detail.opponentResponse = {
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    };
    detail.players = detail.players.map((player) => ({ ...player, squadId: HOME_ID }));

    const parsed = matchDetailSchema.parse(detail);
    expect(parsed.awaySquad?.id).toBe(AWAY_ID);
    expect(parsed.opponentResponse).toEqual({
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    });
    expect(parsed.players.every((player) => player.squadId === HOME_ID)).toBe(true);
    expect(parsed.teamMode).toBe("none");
    expect(TEAM_MODE).not.toContain("squads");
  });

  it("keeps build-18 request bodies valid and admits only UUID side extensions", () => {
    expect(rsvpInput.parse({ rsvp: "in" })).toEqual({ rsvp: "in" });
    expect(addPlayerInput.parse({ name: "Legacy guest" })).toEqual({ name: "Legacy guest" });
    expect(guestTapInInput.parse({ name: "Public guest" })).toEqual({ name: "Public guest" });

    expect(rsvpInput.parse({ rsvp: "in", squadId: HOME_ID }).squadId).toBe(HOME_ID);
    expect(addPlayerInput.parse({ name: "Away guest", squadId: AWAY_ID }).squadId).toBe(AWAY_ID);
    expect(guestTapInInput.parse({ name: "Away guest", squadId: AWAY_ID }).squadId).toBe(AWAY_ID);
    for (const schema of [rsvpInput, addPlayerInput, guestTapInInput]) {
      const base = schema === rsvpInput
        ? { rsvp: "in", squadId: "home" }
        : { name: "Guest name", squadId: "home" };
      expect(schema.safeParse(base).success).toBe(false);
    }
  });

  it("requires both sides on the dedicated create shape while leaving ordinary create separate", () => {
    const base = {
      venueId: "30000000-0000-4000-8000-000000000001",
      kickoffAt: "2026-10-01T20:00:00.000Z",
      minPlayers: 10,
    };
    expect(createSquadMatchInput.safeParse({
      ...base,
      homeSquadId: HOME_ID,
      awaySquadId: AWAY_ID,
    }).success).toBe(true);
    expect(createSquadMatchInput.safeParse({ ...base, homeSquadId: HOME_ID }).success).toBe(false);
    expect(createSquadMatchInput.safeParse({
      ...base,
      homeSquadId: HOME_ID,
      awaySquadId: "not-a-squad",
    }).success).toBe(false);
  });

  it("keeps mock summaries and public choices aligned with pending and accepted state", async () => {
    const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
    const detail = state.matches[0];
    const away = state.squads.find((squad) => squad.id === AWAY_ID);
    if (!detail || !away) throw new Error("Missing squad fixture");
    detail.awaySquad = {
      id: away.id,
      name: away.name,
      timezone: away.timezone,
      crest: away.crest,
    };
    detail.opponentResponse = { status: "pending", respondedAt: null };
    const api = createMockApi(state);

    const pendingSummary = (await api.listMatches()).find((match) => match.id === detail.id);
    expect(matchSummarySchema.parse(pendingSummary)).toMatchObject({
      awaySquad: { id: AWAY_ID },
      opponentResponse: { status: "pending", respondedAt: null },
    });
    expect((await api.getPublicMatch(detail.slug)).guestSquadChoices).toEqual([
      { id: detail.squad.id, name: detail.squad.name },
    ]);

    state.matches[0]!.opponentResponse = {
      status: "accepted",
      respondedAt: "2026-09-11T12:00:00.000Z",
    };
    const acceptedApi = createMockApi(state);
    expect((await acceptedApi.getPublicMatch(detail.slug)).guestSquadChoices).toEqual([
      { id: detail.squad.id, name: detail.squad.name },
      { id: away.id, name: away.name },
    ]);
  });
});
