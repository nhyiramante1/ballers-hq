import { matches, squadMembers, squads, users, venues } from '@campus-ball/db';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadSquadHeadToHead, loadSquadResultRecords } from './results';
import { createMatchService } from '../match/service';

const NOW = new Date('2026-09-15T00:00:00Z');

describe('squad result projections against a real database', () => {
  let harness: TestDatabase;
  let hostId: string;
  let venueId: string;
  let homeId: string;
  let awayId: string;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    hostId = crypto.randomUUID();
    await harness.db.insert(users).values({ id: hostId, name: 'Host', email: `${hostId}@example.com`, emailVerified: false });
    const [venue] = await harness.db.insert(venues).values({ name: 'Record Pitch', area: 'Campus', lat: 1, lng: 1 }).returning();
    const created = await harness.db.insert(squads).values([
      { name: 'Home', normalizedHandle: 'home-record', createdBy: hostId },
      { name: 'Away', normalizedHandle: 'away-record', createdBy: hostId },
    ]).returning();
    if (!venue || !created[0] || !created[1]) throw new Error('record fixtures failed');
    venueId = venue.id; homeId = created[0].id; awayId = created[1].id;
  });
  afterAll(async () => harness?.close());

  async function add(patch: Partial<typeof matches.$inferInsert>) {
    await harness.db.insert(matches).values({
      slug: crypto.randomUUID(), squadId: homeId, awaySquadId: awayId,
      awaySquadAcceptedAt: new Date('2026-09-01T00:00:00Z'), hostId, venueId,
      kickoffAt: new Date('2026-09-10T00:00:00Z'), durationMin: 60, minPlayers: 2, status: 'completed',
      resultOutcome: 'home_win', resultReportedAt: new Date('2026-09-10T02:00:00Z'),
      resultChallengeClosesAt: new Date('2026-09-13T02:00:00Z'), resultRevision: 1,
      ...patch,
    });
  }

  it('derives final, disputed and unreported attribution without counting off-app matches', async () => {
    await add({});
    await add({ resultOutcome: 'draw' });
    await add({ resultDisputedAt: new Date('2026-09-11T00:00:00Z'),
      resultDisputedBySquadId: awayId });
    await add({ resultOutcome: 'draw', resultDisputedAt: new Date('2026-09-11T01:00:00Z'),
      resultDisputedBySquadId: homeId });
    await add({ resultOutcome: null, resultReportedAt: null, resultChallengeClosesAt: null, resultRevision: 0 });
    await add({ awaySquadId: null, opponentName: 'Off App FC', awaySquadAcceptedAt: null,
      resultOutcome: null, resultReportedAt: null, resultChallengeClosesAt: null, resultRevision: 0 });

    const records = await loadSquadResultRecords(harness.db, [homeId, awayId], NOW);
    expect(records.get(homeId)).toEqual({ wins: 1, draws: 1, losses: 0, disputesRaised: 1, unreportedAsHome: 1 });
    expect(records.get(awayId)).toEqual({ wins: 0, draws: 1, losses: 1, disputesRaised: 1, unreportedAsHome: 0 });
    await expect(loadSquadHeadToHead(harness.db, awayId, {
      id: homeId, name: 'Home', timezone: 'America/Detroit', crest: null,
    }, NOW)).resolves.toMatchObject({ wins: 0, draws: 1, losses: 1,
      disputesRaisedBySubject: 1, disputesRaisedByOpponent: 1 });
  });

  it('composes inverse head-to-head for both chairs and none for an ambiguous dual member', async () => {
    const awayViewerId = crypto.randomUUID();
    const dualViewerId = crypto.randomUUID();
    await harness.db.insert(users).values([
      { id: awayViewerId, name: 'Away viewer', email: `${awayViewerId}@example.com`, emailVerified: false },
      { id: dualViewerId, name: 'Dual viewer', email: `${dualViewerId}@example.com`, emailVerified: false },
    ]);
    await harness.db.insert(squadMembers).values([
      { squadId: homeId, userId: hostId, role: 'owner' },
      { squadId: awayId, userId: awayViewerId, role: 'owner' },
      { squadId: homeId, userId: dualViewerId, role: 'member' },
      { squadId: awayId, userId: dualViewerId, role: 'member' },
    ]);
    await add({});
    const [match] = await harness.db.select({ id: matches.id }).from(matches);
    if (!match) throw new Error('missing composed match');
    const service = createMatchService(harness.db);

    await expect(service.get(match.id, hostId)).resolves.toMatchObject({
      headToHead: { opponent: { id: awayId }, wins: 1, draws: 0, losses: 0 },
    });
    await expect(service.get(match.id, awayViewerId)).resolves.toMatchObject({
      headToHead: { opponent: { id: homeId }, wins: 0, draws: 0, losses: 1 },
    });
    await expect(service.get(match.id, dualViewerId)).resolves.toMatchObject({ headToHead: null });
  });
});
