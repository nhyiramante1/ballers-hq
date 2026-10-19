import { describe, expect, it } from "vitest";
import { createMockApi, createReviewFixtureState } from "./index";

describe("mock pitch clash parity", () => {
  it("returns the same own/public/private facts and half-open boundary", async () => {
    const state = createReviewFixtureState(new Date("2026-09-23T09:00:00Z"));
    const base = state.matches[0];
    const ownSquad = state.squads.find(squad => squad.memberIds.includes(state.currentUserId));
    const otherSquad = state.squads.find(squad => !squad.memberIds.includes(state.currentUserId));
    if (!base || !ownSquad || !otherSquad) throw new Error("Incomplete pitch clash fixture");
    const make = (id: string, kickoffAt: string, status: typeof base.status,
      title: string, own: boolean, venueId = base.venue.id) => {
      const match = JSON.parse(JSON.stringify(base)) as typeof base;
      match.id = id;
      match.slug = id;
      match.kickoffAt = kickoffAt;
      match.durationMin = 60;
      match.status = status;
      match.title = title;
      match.venue.id = venueId;
      match.hostId = own ? state.currentUserId : otherSquad.createdBy;
      const squad = own ? ownSquad : otherSquad;
      match.squad = { id: squad.id, name: squad.name, timezone: squad.timezone, crest: squad.crest };
      match.awaySquad = null;
      match.players = [];
      return match;
    };
    state.matches = [
      make("own", "2026-09-23T10:00:00Z", "filling", "Own fixture", true),
      make("public", "2026-09-23T10:30:00Z", "filling", "Public fixture", false),
      make("private", "2026-09-23T10:45:00Z", "draft", "Secret fixture", false),
      make("adjacent", "2026-09-23T13:15:00Z", "filling", "Adjacent", false),
      make("inside-cap", "2026-09-23T12:15:00Z", "filling", "Inside cap", false),
      make("cancelled", "2026-09-23T10:30:00Z", "cancelled", "Cancelled", false),
      make("elsewhere", "2026-09-23T10:30:00Z", "filling", "Elsewhere", false, "other-venue"),
    ];

    await expect(createMockApi(state).checkPitchClashes({
      venueId: base.venue.id,
      kickoffAt: "2026-09-23T10:15:00.000Z",
      durationMin: 45,
    })).resolves.toEqual([
      { relation: "own", title: "Own fixture" },
      { relation: "other", title: "Public fixture" },
      { relation: "other", title: null },
      { relation: "other", title: "Inside cap" },
    ]);
  });
});
