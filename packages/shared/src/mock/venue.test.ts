import { describe, expect, it } from 'vitest';
import { createFixtureState } from './fixtures';
import { createMockApi } from './index';

async function fixture() {
  const state = createFixtureState();
  const match = state.matches[0];
  if (!match) throw new Error('The fixture needs a match');
  state.currentUserId = match.hostId;
  match.kickoffAt = new Date(state.now.getTime() + 30 * 60_000).toISOString();
  match.durationMin = 90; match.status = 'filling'; match.endedAt = null;
  const actor = match.players.find(player => player.userId === state.currentUserId);
  const others = match.players.filter(player => player.userId !== state.currentUserId && player.userId !== null);
  for (const player of match.players) player.rsvp = 'out';
  if (actor) actor.rsvp = 'in';
  const answers = ['in', 'conditional', 'waitlist', 'out'] as const;
  for (const [index, player] of others.entries()) player.rsvp = answers[index % answers.length]!;
  const api = createMockApi(state);
  const to = (await api.listVenues()).find(venue => venue.id !== match.venue.id)!;
  return { api, match, to, state, others };
}

describe('mock location change parity', () => {
  it('updates detail, summary, public venue, history and the answered audience without the actor or Out', async () => {
    const { api, match, to, others } = await fixture();
    const changed = await api.updateMatchVenue(match.id, { venueId: to.id });
    expect(changed.venue.id).toBe(to.id);
    expect(changed.venueHistory).toHaveLength(1);
    expect(changed.latestVenueChange).toMatchObject({ from: { id: match.venue.id }, to: { id: to.id } });
    expect((await api.listMatches()).find(candidate => candidate.id === match.id)?.latestVenueChange).toEqual(changed.latestVenueChange);
    expect((await api.getPublicMatch(match.slug)).venueName).toBe(to.name);
    expect(api.listVenueNotifications()[0]!.userIds.sort()).toEqual(others.filter((_, index) => index % 4 !== 3)
      .map(player => player.userId).sort());
    await api.updateMatchVenue(match.id, { venueId: to.id });
    expect(api.listVenueNotifications()).toHaveLength(1);
    expect((await api.getMatch(match.id)).venueHistory).toHaveLength(1);
  });

  it('allows a move mid-match and refuses the exact scheduled end', async () => {
    const { api, match, to } = await fixture();
    api.advanceTo(new Date(Date.parse(match.kickoffAt) + 60_000));
    await expect(api.updateMatchVenue(match.id, { venueId: to.id })).resolves.toMatchObject({ venue: { id: to.id } });
    api.advanceTo(new Date(Date.parse(match.kickoffAt) + match.durationMin * 60_000));
    await expect(api.updateMatchVenue(match.id, { venueId: match.venue.id })).rejects.toMatchObject({ code: 'validation_failed' });
  });

  it('refuses an ordinary member, invalid venues, draft, cancelled and recorded full time', async () => {
    const initial = await fixture();
    await expect(initial.api.updateMatchVenue(initial.match.id, { venueId: '00000000-0000-4000-8000-000000000999' }))
      .rejects.toMatchObject({ code: 'validation_failed' });
    for (const status of ['draft', 'cancelled', 'completed'] as const) {
      const { state, match, to } = await fixture();
      match.status = status;
      if (status === 'completed') match.endedAt = state.now.toISOString();
      await expect(createMockApi(state).updateMatchVenue(match.id, { venueId: to.id }))
        .rejects.toMatchObject({ code: 'validation_failed' });
    }
    const { state, match, to } = await fixture();
    const squad = state.squads.find(squad => squad.id === match.squad.id)!;
    const member = squad.memberIds.find(id => id !== match.hostId && !['owner', 'manager'].includes(squad.memberRoles?.[id] ?? 'member'));
    if (!member) throw new Error('The fixture needs an ordinary member');
    state.currentUserId = member;
    await expect(createMockApi(state).updateMatchVenue(match.id, { venueId: to.id }))
      .rejects.toMatchObject({ code: 'not_found' });
  });
});
