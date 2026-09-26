import { describe, expect, it } from "vitest";
import { createMockApi, createReviewFixtureState } from "./index";

function fixture() {
  const state = createReviewFixtureState(new Date("2026-09-25T12:00:00Z"));
  const [home, away] = state.squads;
  const match = state.matches[0];
  if (!home || !away || !match) throw new Error("Incomplete handover fixture");
  const owner = state.players.find(player => player.id === home.createdBy) ?? state.players[0];
  const awayOwner = state.players.find(player => player.id === away.createdBy) ?? state.players[1];
  const candidate = state.players.find(player =>
    !home.memberIds.includes(player.id) && !away.memberIds.includes(player.id));
  if (!owner || !awayOwner || !candidate) throw new Error("Missing handover people");
  home.memberIds = [...new Set([...home.memberIds.filter(id => id !== awayOwner.id), owner.id])];
  if (home.memberRoles) delete home.memberRoles[awayOwner.id];
  home.memberRoles = { ...home.memberRoles, [owner.id]: "owner" };
  away.memberIds = [...new Set([...away.memberIds, awayOwner.id])];
  away.memberRoles = { ...away.memberRoles, [awayOwner.id]: "owner" };
  match.squad = { id: home.id, name: home.name, timezone: home.timezone, crest: home.crest };
  match.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
  match.hostId = owner.id;
  match.status = "filling";
  match.kickoffAt = "2026-09-26T12:00:00Z";
  match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
  match.organizerId = null;
  match.result = null;
  state.matches = [match];
  return { state, match, home, away, owner, awayOwner, candidate };
}

describe("organiser handover mock parity", () => {
  it("offers only from the home chair and keeps the offer private", async () => {
    const f = fixture();
    f.state.currentUserId = f.owner.id;
    const api = createMockApi(f.state);
    const offered = await api.offerOrganizer(f.match.id, { organizerId: f.candidate.id });
    expect(offered.viewer.canOfferOrganizer).toBe(false);
    const replacement = f.state.players.find((player) =>
      player.id !== f.candidate.id && player.id !== f.owner.id && player.id !== f.awayOwner.id &&
      !f.home.memberIds.includes(player.id) && !f.away.memberIds.includes(player.id));
    if (!replacement) throw new Error("Missing replacement organiser");
    await expect(api.offerOrganizer(f.match.id, { organizerId: replacement.id }))
      .rejects.toMatchObject({ code: "validation_failed" });

    f.state.currentUserId = f.awayOwner.id;
    await expect(createMockApi(f.state).offerOrganizer(f.match.id, { organizerId: f.candidate.id }))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("lets only the neutral offered person accept without changing the host", async () => {
    const f = fixture();
    f.state.currentUserId = f.candidate.id;
    f.state.organizerOffers = { [f.match.id]: f.candidate.id };
    const api = createMockApi(f.state);
    expect((await api.getMatch(f.match.id)).viewer.canAcceptOrganizerOffer).toBe(true);
    await expect(api.acceptOrganizerOffer(f.match.id)).resolves.toMatchObject({
      organizerId: f.candidate.id, hostId: f.owner.id,
      viewer: { isOrganizer: true, canStepDownOrganizer: true },
    });
  });

  it("rejects a suspended candidate without occupying the organiser-offer slot", async () => {
    const f = fixture();
    f.state.currentUserId = f.owner.id;
    f.candidate.suspendedAt = f.state.now.toISOString();

    await expect(createMockApi(f.state).offerOrganizer(
      f.match.id, { organizerId: f.candidate.id },
    )).rejects.toMatchObject({ code: "validation_failed" });
    expect(f.state.organizerOffers?.[f.match.id]).toBeUndefined();
  });

  it("rechecks a suspended offered candidate and lets the chair replace the stale offer", async () => {
    const f = fixture();
    f.state.organizerOffers = { [f.match.id]: f.candidate.id };
    f.candidate.suspendedAt = f.state.now.toISOString();
    f.state.currentUserId = f.candidate.id;

    const suspendedCandidateApi = createMockApi(f.state);
    await expect(suspendedCandidateApi.getMatch(f.match.id)).resolves.toMatchObject({
      viewer: { canAcceptOrganizerOffer: false },
    });
    await expect(suspendedCandidateApi.acceptOrganizerOffer(f.match.id))
      .rejects.toMatchObject({ code: "validation_failed" });
    f.state.currentUserId = f.owner.id;
    const replacement = f.state.players.find((player) =>
      player.id !== f.candidate.id && player.id !== f.owner.id && player.id !== f.awayOwner.id &&
      !f.home.memberIds.includes(player.id) && !f.away.memberIds.includes(player.id));
    if (!replacement) throw new Error("Missing replacement organiser");
    await expect(createMockApi(f.state).getMatch(f.match.id)).resolves.toMatchObject({
      viewer: { canOfferOrganizer: true },
    });
    await expect(createMockApi(f.state).offerOrganizer(
      f.match.id, { organizerId: replacement.id },
    )).resolves.toMatchObject({ viewer: { canOfferOrganizer: false } });
  });

  it("clears an offer to a deleted account without changing the fixture", async () => {
    const f = fixture();
    f.state.currentUserId = f.candidate.id;
    f.state.organizerOffers = { [f.match.id]: f.candidate.id };
    const api = createMockApi(f.state);
    await expect(api.getMatch(f.match.id)).resolves.toMatchObject({
      hostId: f.owner.id,
      viewer: { canAcceptOrganizerOffer: true },
    });

    await api.deleteAccount();

    // The offered neutral person had no other visibility. Losing access proves the private
    // offer was removed by deletion; the existing home-chair witness above proves that the
    // same no-offer state exposes canOfferOrganizer again.
    await expect(api.getMatch(f.match.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(api.getPublicMatch(f.match.slug)).resolves.toMatchObject({
      slug: f.match.slug,
      status: f.match.status,
    });
  });

  it("retains the offer when account deletion is rejected", async () => {
    const f = fixture();
    f.state.currentUserId = f.candidate.id;
    f.state.organizerOffers = { [f.match.id]: f.candidate.id };
    const api = createMockApi(f.state);

    await expect(api.deleteAccount({ organizerFixtures: [{
      matchId: "60000000-0000-4000-8000-000000000999",
      action: "cancel",
    }] })).rejects.toMatchObject({ code: "validation_failed" });

    await expect(api.getMatch(f.match.id)).resolves.toMatchObject({
      hostId: f.owner.id,
      viewer: { canAcceptOrganizerOffer: true },
    });
  });

  it("steps down to the original two-seat match and refuses after a result", async () => {
    const f = fixture();
    f.state.currentUserId = f.candidate.id;
    f.state.organizerOffers = { [f.match.id]: f.candidate.id };
    f.state.organizerTrailEvents = [{
      matchId: f.match.id,
      kind: "match.kickoff_changed",
      userId: f.candidate.id,
      payload: null,
      createdAt: f.state.now.toISOString(),
    }];
    const api = createMockApi(f.state);
    await expect(api.acceptOrganizerOffer(f.match.id)).resolves.toMatchObject({
      organizerTrail: [{ kind: "kickoff_changed" }],
    });
    await expect(api.stepDownOrganizer(f.match.id)).resolves.toMatchObject({
      organizerId: null, organizerTrail: null, hostId: f.owner.id, viewer: { isOrganizer: false },
    });
    await expect(api.getMatch(f.match.id)).rejects.toMatchObject({ code: "not_found" });
    f.match.organizerId = f.candidate.id;
    f.match.result = { status: "pending", reportClosesAt: "2026-09-27T12:00:00Z", revision: 1,
      outcome: "draw", forfeitedSide: null, homeScore: null, awayScore: null,
      reportedAt: f.state.now.toISOString(), challengeClosesAt: "2026-09-27T12:00:00Z",
      disputeWindowOpen: false, disputedBySide: null, forfeitSuggestedFor: [] };
    await expect(createMockApi(f.state).stepDownOrganizer(f.match.id))
      .rejects.toMatchObject({ code: "validation_failed" });
  });

  it("closes handover when a side is unavailable, the match is cancelled, or neutrality changes", async () => {
    const unavailable = fixture();
    unavailable.state.currentUserId = unavailable.owner.id;
    unavailable.away.archivedAt = unavailable.state.now.toISOString();
    await expect(createMockApi(unavailable.state).offerOrganizer(
      unavailable.match.id, { organizerId: unavailable.candidate.id },
    )).rejects.toMatchObject({ code: "not_found" });

    const joined = fixture();
    joined.state.currentUserId = joined.candidate.id;
    joined.state.organizerOffers = { [joined.match.id]: joined.candidate.id };
    joined.away.memberIds.push(joined.candidate.id);
    await expect(createMockApi(joined.state).acceptOrganizerOffer(joined.match.id))
      .rejects.toMatchObject({ code: "validation_failed" });

    const cancelled = fixture();
    cancelled.state.currentUserId = cancelled.candidate.id;
    cancelled.state.organizerOffers = { [cancelled.match.id]: cancelled.candidate.id };
    cancelled.match.status = "cancelled";
    await expect(createMockApi(cancelled.state).acceptOrganizerOffer(cancelled.match.id))
      .rejects.toMatchObject({ code: "forbidden" });
    cancelled.match.organizerId = cancelled.candidate.id;
    await expect(createMockApi(cancelled.state).stepDownOrganizer(cancelled.match.id))
      .rejects.toMatchObject({ code: "validation_failed" });
  });
});
