import { describe, expect, it } from 'vitest';
import { createFixtureState, createMockApi } from './index';
function world(founder = true) {
  const seed = createFixtureState(), viewer = seed.players.find(p => p.id === seed.currentUserId)!;
  viewer.isFoundingMember = founder; viewer.ogBadgeRevealedAt = null;
  const match = seed.matches.find(m => m.players.some(p => p.userId === viewer.id))!;
  match.kickoffAt = seed.now.toISOString(); match.endedAt = null; match.status = 'locked';
  const row = match.players.find(p => p.userId === viewer.id)!;
  row.rsvp = 'in'; row.isVerified = true; row.checkedInAt = null; row.attendance = 'unknown';
  return { seed, viewer, match, row };
}
describe('mock OG route provenance', () => {
  it('vouch and host-add leave a founder badge unearned', async () => {
    const { seed, match } = world();
    match.hostId = seed.currentUserId; match.status = 'completed';
    match.kickoffAt = new Date(seed.now.getTime() - 120 * 60_000).toISOString();
    match.endedAt = new Date(seed.now.getTime() - 60 * 60_000).toISOString();
    const subject = match.players.find(p => p.userId && p.userId !== seed.currentUserId)!;
    const profile = seed.players.find(p => p.id === subject.userId)!;
    profile.isFoundingMember = true; profile.ogBadgeRevealedAt = null;
    subject.attendance = 'no_show'; subject.checkedInAt = null; subject.rsvp = 'in'; subject.isVerified = true;
    const api = createMockApi(seed);
    await api.vouchForPlayer(match.id, subject.id);
    expect((await api.getPlayer(profile.id)).ogBadgeRevealedAt).toBeNull();
    await api.undoVouchForPlayer(match.id, subject.id);
    await api.addPlayer(match.id, { userId: profile.id, name: profile.displayName });
    expect((await api.getPlayer(profile.id)).ogBadgeRevealedAt).toBeNull();
  });
  it.each([true, false])('self-check-in stamps only a founder (%s)', async founder => {
    const { seed, match } = world(founder), api = createMockApi(seed);
    await api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 });
    expect((await api.me()).ogBadgeRevealedAt).toBe(founder ? seed.now.toISOString() : null);
  });
  it('heals from past self-check-in provenance once, not from an attendance row alone', async () => {
    const { seed, row, viewer } = world();
    row.checkedInAt = seed.now.toISOString(); row.attendance = 'present';
    expect((await createMockApi(seed).me()).ogBadgeRevealedAt).toBeNull();
    seed.selfCheckIns = [{ userId: viewer.id, at: seed.now.toISOString() }];
    const api = createMockApi(seed), first = await api.me();
    api.advanceTo(new Date(seed.now.getTime() + 60_000));
    expect((await api.me()).ogBadgeRevealedAt).toBe(first.ogBadgeRevealedAt);
    expect(first.ogBadgeRevealedAt).toBe(seed.now.toISOString());
  });
  it('ignores another account, a future event and a non-founder', async () => {
    const { seed } = world(false);
    seed.selfCheckIns = [{ userId: seed.currentUserId, at: seed.now.toISOString() }];
    expect((await createMockApi(seed).me()).ogBadgeRevealedAt).toBeNull();
    const f = world();
    f.seed.selfCheckIns = [{ userId: 'other', at: seed.now.toISOString() }, { userId: f.viewer.id, at: '2099-01-01T00:00:00Z' }];
    expect((await createMockApi(f.seed).me()).ogBadgeRevealedAt).toBeNull();
  });
});
