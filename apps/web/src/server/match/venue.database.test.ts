import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { events, matches, matchPlayers, profiles, pushTokens, squadMembers, squads, users, venues } from '@campus-ball/db';
import { createMatchService } from './service';
import * as pushRuntime from '../push/runtime';
import type { PushNotification, ApnsSender } from '../push/apns';

describe('change match location against the real database', () => {
  let harness: TestDatabase;
  const kickoff = new Date('2026-10-20T22:00:00Z');
  const start = new Date('2026-10-20T21:00:00Z');
  beforeEach(async () => {
    harness ??= await createTestDatabase(); await harness.reset(); vi.setSystemTime(start);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const names = ['host', 'owner', 'manager', 'awayOwner', 'awayManager', 'member', 'outsider', 'maybe', 'late', 'waitlist', 'out', 'quiet'];
    const people: Record<string, string> = {};
    for (const name of names) {
      const id = crypto.randomUUID(); people[name] = id;
      await harness.db.insert(users).values({ id, name, email: `${id}@example.com` });
      await harness.db.insert(profiles).values({ userId: id, displayName: name,
        matchCallsNotificationsEnabled: name !== 'quiet' });
      await harness.db.insert(pushTokens).values({ userId: id, token: `token-${name}`, platform: 'ios' });
    }
    const [home, away] = await harness.db.insert(squads).values([
      { name: 'Home FC', normalizedHandle: `h-${crypto.randomUUID()}`, createdBy: people.owner },
      { name: 'Away FC', normalizedHandle: `a-${crypto.randomUUID()}`, createdBy: people.awayOwner },
    ]).returning();
    const memberships: Array<[string, 'member' | 'owner' | 'manager', string]> = [
      ['host', 'member', home.id], ['owner', 'owner', home.id], ['manager', 'manager', home.id],
      ['awayOwner', 'owner', away.id], ['awayManager', 'manager', away.id],
      ...['member', 'maybe', 'late', 'waitlist', 'out', 'quiet'].map((name): [string, 'member', string] => [name, 'member', home.id]),
    ];
    for (const [name, role, squadId] of memberships) {
      await harness.db.insert(squadMembers).values({ squadId, userId: people[name], role });
    }
    const [from, to, inactive] = await harness.db.insert(venues).values([
      { name: 'Original pitch', area: 'Test', lat: 42, lng: -85 },
      { name: 'New pitch', area: 'Test', lat: 42.01, lng: -85.01 },
      { name: 'Closed pitch', area: 'Test', lat: 42, lng: -85, isActive: false },
    ]).returning();
    const [match] = await harness.db.insert(matches).values({ slug: `move-${crypto.randomUUID()}`,
      squadId: home.id, awaySquadId: away.id, awaySquadAcceptedAt: start,
      hostId: people.host, venueId: from.id, kickoffAt: kickoff, durationMin: 90, minPlayers: 2,
      status: 'locked', lockedAt: start }).returning();
    for (const name of names.filter(name => name !== 'outsider')) {
      const rsvp = name === 'maybe' ? 'conditional' : name === 'waitlist' ? 'waitlist'
        : ['host', 'member', 'late', 'quiet', 'awayOwner'].includes(name) ? 'in' : 'out';
      await harness.db.insert(matchPlayers).values({ matchId: match.id, userId: people[name],
        squadId: name.startsWith('away') ? away.id : home.id, source: 'app', rsvp, isVerified: true,
        ...(name === 'late' ? { arrangedArrivalAt: new Date('2026-10-20T22:30:00Z'),
          firstCommittedAt: start, commitmentTracked: true } : {}) });
    }
    const deliveries: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const sender: ApnsSender = async (tokens, notification) => {
      deliveries.push({ tokens, notification });
      return tokens.map(token => ({ token, status: 200, outcome: 'delivered' as const }));
    };
    vi.spyOn(pushRuntime, 'bestEffortApnsSender').mockReturnValue(sender);
    return { people, home, away, from, to, inactive, match, deliveries, service: createMatchService(harness.db) };
  }

  it.each(['host', 'owner', 'manager', 'awayOwner', 'awayManager'])('allows %s, including both squads managers', async role => {
    const fixture = await seed();
    const result = await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people[role]);
    expect(result.venue.id).toBe(fixture.to.id);
  });

  it.each(['member', 'outsider'])('refuses %s without disclosing the match', async role => {
    const fixture = await seed();
    await expect(fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people[role]))
      .rejects.toMatchObject({ code: 'not_found' });
  });

  it('allows mid-match, records who/from/to/time, updates summaries and sends the exact opted-in audience', async () => {
    const fixture = await seed(); vi.setSystemTime(new Date('2026-10-20T22:30:00Z'));
    const result = await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people.host);
    expect(result.latestVenueChange).toMatchObject({ from: { id: fixture.from.id }, to: { id: fixture.to.id },
      actorName: 'host', changedAt: '2026-10-20T22:30:00.000Z' });
    expect(result.venueHistory).toHaveLength(1);
    const recorded = await harness.db.select().from(events).where(eq(events.matchId, fixture.match.id));
    expect(recorded.filter(event => event.kind === 'match.venue_changed')).toMatchObject([
      { userId: fixture.people.host, payload: { from: { id: fixture.from.id }, to: { id: fixture.to.id } } },
    ]);
    const listed = (await fixture.service.list(fixture.people.host)).find(match => match.id === result.id);
    expect(listed?.venue.id).toBe(fixture.to.id);
    expect(listed?.latestVenueChange).toEqual(result.latestVenueChange);
    const tokens = fixture.deliveries.flatMap(delivery => delivery.tokens).sort();
    expect(tokens).toEqual(['token-awayOwner', 'token-late', 'token-maybe', 'token-member', 'token-waitlist']);
    expect(fixture.deliveries[0].notification).toMatchObject({ title: 'Location changed', slug: fixture.match.slug });
    expect(fixture.deliveries[0].notification.body).toContain('New pitch');
    expect(fixture.deliveries[0].notification.body).toContain('Home FC');
    expect(fixture.deliveries[0].notification.body).toMatch(/\d{1,2}:\d{2}/);
  });

  it('respects the master switch, keeps multiple changes in order and reports the last venue', async () => {
    const fixture = await seed();
    await harness.db.update(profiles).set({ matchNotificationsEnabled: false }).where(eq(profiles.userId, fixture.people.member));
    await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people.host);
    const movedBack = await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.from.id }, fixture.people.owner);
    const again = await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people.manager);
    expect(again.venueHistory?.map(change => change.to.id)).toEqual([fixture.to.id, fixture.from.id, fixture.to.id]);
    expect(again.latestVenueChange?.actorName).toBe('manager');
    expect(Date.parse(again.latestVenueChange!.changedAt)).toBeGreaterThan(Date.parse(movedBack.latestVenueChange!.changedAt));
    expect(fixture.deliveries.flatMap(delivery => delivery.tokens)).not.toContain('token-member');
  });

  it.each(['scheduled', 'after scheduled', 'recorded', 'after recorded', 'cancelled', 'draft'])('refuses the %s closed boundary', async boundary => {
    const fixture = await seed();
    if (boundary.includes('scheduled')) vi.setSystemTime(new Date(boundary === 'scheduled' ? '2026-10-20T23:30:00Z' : '2026-10-20T23:30:00.001Z'));
    if (boundary.includes('recorded')) {
      const endedAt = new Date('2026-10-20T22:30:00Z');
      vi.setSystemTime(new Date(endedAt.getTime() + (boundary === 'recorded' ? 0 : 1)));
      await harness.db.update(matches).set({ endedAt }).where(eq(matches.id, fixture.match.id));
    }
    if (boundary === 'cancelled') await harness.db.update(matches).set({ cancelledAt: start }).where(eq(matches.id, fixture.match.id));
    if (boundary === 'draft') await harness.db.update(matches).set({ status: 'draft' }).where(eq(matches.id, fixture.match.id));
    await expect(fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people.host))
      .rejects.toMatchObject({ code: 'validation_failed' });
    expect(fixture.deliveries).toEqual([]);
  });

  it('does not roll back the location or history if notification delivery fails', async () => {
    const fixture = await seed();
    vi.mocked(pushRuntime.bestEffortApnsSender).mockReturnValue(async () => { throw new Error('Transport unavailable'); });
    const result = await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.to.id }, fixture.people.host);
    expect(result.venue.id).toBe(fixture.to.id); expect(result.venueHistory).toHaveLength(1);
    expect((await fixture.service.get(fixture.match.id, fixture.people.awayOwner)).latestVenueChange).toEqual(result.latestVenueChange);
  });

  it('does not emit or notify for a no-op, rejects inactive and inaccessible private venues atomically', async () => {
    const fixture = await seed();
    await fixture.service.updateVenue(fixture.match.id, { venueId: fixture.from.id }, fixture.people.host);
    const [privateSquad] = await harness.db.insert(squads).values({ name: 'Private',
      normalizedHandle: `private-${crypto.randomUUID()}`, createdBy: fixture.people.outsider }).returning();
    const [privatePitch] = await harness.db.insert(venues).values({ name: 'Private pitch', area: 'Test',
      lat: 42, lng: -85, squadId: privateSquad.id }).returning();
    for (const venue of [fixture.inactive, privatePitch]) {
      await expect(fixture.service.updateVenue(fixture.match.id, { venueId: venue.id }, fixture.people.host))
        .rejects.toMatchObject({ code: 'validation_failed' });
    }
    expect(fixture.deliveries).toEqual([]);
    expect(await harness.db.select().from(events).where(eq(events.matchId, fixture.match.id))).toEqual([]);
    expect((await fixture.service.get(fixture.match.id, fixture.people.host)).venue.id).toBe(fixture.from.id);
  });
});
