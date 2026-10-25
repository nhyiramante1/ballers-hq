import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, attendanceReports, events, lineupPreferences, matchMvpVotes, matchPlayers, matchRoles, matches, profiles, ratings, squadMembers, squads, userBlocks, users, venues } from '@campus-ball/db';
import { matchSummarySchema, type MatchSummary } from '@campus-ball/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { performance } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';
import { createMatchService } from './service';
import { legacyMatchList } from './summary-list-reference.test-support';
import { loadMatchSummaries } from './summary-list';
import { createPlayerService } from '../player/service';
const NOW = new Date('2026-10-20T20:00:00Z'),
  at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const names = ['owner', 'manager', 'member', 'away-owner', 'away-member', 'organizer', 'guest', 'dual'] as const;
type Seat = typeof names[number];
let h: TestDatabase, people: Record<Seat, string>, matchIds: string[];
async function seed() {
  const entries = await Promise.all(names.map(async name => {
    const id = crypto.randomUUID();
    await h.db.insert(users).values({
      id,
      name,
      email: `${id}@example.test`,
      emailVerified: true
    });
    await h.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: id,
      accountId: id,
      providerId: 'google'
    });
    await h.db.insert(profiles).values({
      userId: id,
      displayName: name,
      appMode: name === 'organizer' ? 'organizing' : 'playing',
      allowCrossSquadRatings: name !== 'away-member',
      lineupViewMode: 'ours',
      lineupViewRevision: 3
    });
    return [name, id] as const;
  }));
  people = Object.fromEntries(entries) as Record<Seat, string>;
  const [home, away, personal, unavailable] = await h.db.insert(squads).values([{
    name: 'Home',
    normalizedHandle: 'summary-home',
    createdBy: people.owner
  }, {
    name: 'Away',
    normalizedHandle: 'summary-away',
    createdBy: people['away-owner']
  }, {
    name: 'Host drafts',
    normalizedHandle: 'summary-drafts',
    createdBy: people.owner
  }, {
    name: 'Suspended Away',
    normalizedHandle: 'summary-suspended',
    createdBy: people['away-owner'],
    suspendedAt: at(-100)
  }]).returning();
  if (!home || !away || !personal || !unavailable) throw new Error('Missing squads');
  await h.db.insert(squadMembers).values([{
    squadId: home.id,
    userId: people.owner,
    role: 'owner'
  }, {
    squadId: home.id,
    userId: people.manager,
    role: 'manager'
  }, {
    squadId: home.id,
    userId: people.member
  }, {
    squadId: home.id,
    userId: people.dual
  }, {
    squadId: away.id,
    userId: people['away-owner'],
    role: 'owner'
  }, {
    squadId: away.id,
    userId: people['away-member']
  }, {
    squadId: away.id,
    userId: people.dual
  }, {
    squadId: personal.id,
    userId: people.owner,
    role: 'owner'
  }]);
  const [venue] = await h.db.insert(venues).values({
    name: 'Current pitch',
    area: 'Campus',
    lat: 42,
    lng: -85
  }).returning();
  if (!venue) throw new Error('Missing venue');
  matchIds = [];
  for (let index = 0; index < 16; index++) {
    const accepted = [6, 10, 15].includes(index),
      paired = accepted || index === 7 || index === 8 || index === 9;
    const organized = index === 9 || index === 10,
      draft = index === 9 || index === 11;
    const finished = [3, 4, 5, 10, 12, 13].includes(index);
    const kickoffAt = index === 2 ? at(-10) : finished ? at(-120 - index * 60) : at(120 + index * 60);
    const cancelledAt = [12, 13].includes(index) ? at(-2) : null;
    const [match] = await h.db.insert(matches).values({
      slug: `summary-${index}`,
      squadId: index === 11 ? personal.id : home.id,
      hostId: organized ? people.organizer : people.owner,
      organizerUserId: organized ? people.organizer : null,
      organizerOfferUserId: index === 7 ? people.organizer : null,
      awaySquadId: paired ? index === 15 ? unavailable.id : away.id : null,
      awaySquadAcceptedAt: accepted ? at(-3000) : null,
      awaySquadDeclinedAt: index === 8 ? at(-100) : null,
      homeSquadAcceptedAt: index === 10 ? at(-3000) : null,
      homeMinPlayers: paired && (!organized || index === 10) ? 2 : null,
      awayMinPlayers: accepted ? 2 : null,
      homeSharesLineup: paired && (!organized || index === 10) ? false : null,
      awaySharesLineup: paired && (!organized || accepted) ? true : null,
      venueId: venue.id,
      kickoffAt,
      durationMin: 60,
      status: draft ? 'draft' : cancelledAt ? 'cancelled' : finished ? index === 4 ? 'settled' : 'completed' : index === 2 ? 'live' : 'locked',
      cancelledAt,
      lockedAt: draft ? null : at(-4000),
      endedAt: finished && !cancelledAt ? new Date(kickoffAt.getTime() + 60 * 60_000) : null,
      ratingsRevealAt: finished ? at(600) : null,
      ratingsRevealedAt: index === 4 ? at(-60) : null,
      minPlayers: 2,
      maxPlayers: 20,
      teamMode: 'auto',
      title: index === 5 ? 'Home vs Alumni' : null,
      opponentName: index === 5 ? 'Alumni' : null,
      lineupGeneratedAt: draft ? null : at(-3000),
      lineupRevision: 1,
      teamAColour: 'red',
      teamBColour: 'blue',
      resultRevision: [5, 6, 10, 15].includes(index) ? 1 : 0,
      resultOutcome: [5, 6, 10, 15].includes(index) ? 'home_win' : null,
      resultHomeScore: [5, 6, 10, 15].includes(index) ? 3 : null,
      resultAwayScore: [5, 6, 10, 15].includes(index) ? 2 : null,
      resultReportedAt: [5, 6, 10, 15].includes(index) ? at(-100) : null,
      resultReportedBy: [5, 6, 10, 15].includes(index) ? people.owner : null,
      resultChallengeClosesAt: [5, 15].includes(index) ? at(-1) : [6, 10].includes(index) ? at(120) : null,
      createdAt: at(-6000)
    }).returning();
    if (!match) throw new Error('Missing match');
    matchIds.push(match.id);
    const members = [people.owner, people.member, people['away-owner'], people.dual];
    const rows = await h.db.insert(matchPlayers).values(members.map((id, ordinal) => ({
      matchId: match.id,
      userId: id,
      squadId: paired ? ordinal < 2 ? home.id : away.id : null,
      source: 'app' as const,
      isVerified: true,
      rsvp: 'in' as const,
      firstCommittedAt: new Date(kickoffAt.getTime() - 60_000),
      checkedInAt: finished || index === 2 ? kickoffAt : null,
      attendance: finished || index === 2 ? 'present' as const : 'unknown' as const,
      team: ordinal < 2 ? 'a' as const : 'b' as const,
      lineupPosition: 'mid' as const,
      lineupOrdinal: ordinal % 2 + 1,
      createdAt: at(-5000),
      rsvpAt: at(-5000 + ordinal),
      arrangedArrivalAt: index === 1 && ordinal === 1 ? new Date(kickoffAt.getTime() + 20 * 60_000) : null
    }))).returning();
    await h.db.insert(matchPlayers).values({
      matchId: match.id,
      userId: index === 14 ? people.guest : null,
      guestName: index === 14 ? null : 'Pending guest',
      squadId: paired ? home.id : null,
      source: 'web_guest',
      isVerified: index === 14,
      rsvp: 'in',
      attendance: index === 14 ? 'late' : 'unknown',
      checkedInAt: index === 14 ? kickoffAt : null
    });
    await h.db.insert(matchRoles).values({
      matchId: match.id,
      kind: 'ball',
      isRequired: true,
      claimedBy: people.owner
    });
    if (index === 3) {
      await h.db.insert(ratings).values([{
        matchId: match.id,
        raterId: people.owner,
        rateeId: people.member,
        overall: 80,
        createdAt: at(-30)
      }, {
        matchId: match.id,
        raterId: people.member,
        rateeId: people.owner,
        overall: 85
      }, {
        matchId: match.id,
        raterId: people.dual,
        rateeId: people.owner,
        overall: 90
      }]);
      await h.db.insert(events).values({
        matchId: match.id,
        userId: people.owner,
        kind: 'rating.submitted',
        createdAt: at(-10)
      });
      await h.db.insert(attendanceReports).values({
        matchId: match.id,
        subjectId: people.dual,
        reporterId: people.owner,
        kind: 'vouch',
        createdAt: at(-5)
      });
      await h.db.insert(matchMvpVotes).values({
        matchId: match.id,
        voterId: people.owner,
        candidateMatchPlayerId: rows[1]!.id
      });
    }
    if (index === 10) await h.db.insert(lineupPreferences).values({
      userId: people.owner,
      matchId: match.id,
      squadId: home.id,
      mode: 'both'
    });
    if (index === 13) await h.db.insert(events).values({
      matchId: match.id,
      userId: people.owner,
      kind: 'match.not_played',
      createdAt: cancelledAt!
    });
    if (finished && !cancelledAt) await h.db.insert(events).values({
      matchId: match.id,
      userId: people.owner,
      kind: 'match.ended',
      createdAt: match.endedAt!,
      payload: {
        endedAt: match.endedAt!.toISOString(),
        automatic: index === 4
      }
    });
    if (index === 0) await h.db.insert(events).values([{
      matchId: match.id,
      kind: 'match.venue_changed',
      createdAt: at(-20),
      payload: {
        from: {
          id: crypto.randomUUID(),
          name: 'Old pitch'
        },
        to: {
          id: venue.id,
          name: venue.name
        },
        actorName: 'owner'
      }
    }, {
      matchId: match.id,
      kind: 'notification.squad_reminder.sent',
      createdAt: at(-10),
      payload: {
        squadId: home.id,
        remaining: 2
      }
    }]);
  }
  await h.db.insert(userBlocks).values([{
    blockerId: people.owner,
    blockedUserId: people['away-owner']
  }, {
    blockerId: people.guest,
    blockedUserId: people.owner
  }]);
}
beforeAll(async () => {
  vi.useFakeTimers({
    toFake: ['Date']
  });
  vi.setSystemTime(NOW);
  h = await createTestDatabase();
  await seed();
}, 30_000);
afterAll(async () => {
  vi.useRealTimers();
  await h?.close();
});
describe('lean match list equals the original detail-derived summaries', () => {
  it('preserves the distinct rating and MVP rules when other roster profiles are missing', async () => {
    const others = names.filter(name => name !== 'owner').map(name => people[name]);
    const saved = await h.db.select().from(profiles).where(inArray(profiles.userId, others));
    try {
      await h.db.delete(profiles).where(inArray(profiles.userId, others));
      const before = await legacyMatchList(h.db, people.owner);
      const after = await createMatchService(h.db).list(people.owner);
      expect(after.map(row => matchSummarySchema.parse(row))).toEqual(before.map(row => matchSummarySchema.parse(row)));
      // MVP accepts an attended account-backed roster row without a profile; ratings do not.
      expect(after.find(row => row.id === matchIds[3])?.viewer).toMatchObject({
        canVoteMvp: true, hasRatingCandidates: false,
      });
    } finally {
      await h.db.insert(profiles).values(saved);
    }
  }, 30_000);
  it.each(names.flatMap(seat => [false, true].map(modern => ({
    seat,
    modern
  }))))('$seat, modern result/app-mode support=$modern', async ({
    seat,
    modern
  }) => {
    const before = await legacyMatchList(h.db, people[seat], modern, modern);
    const after = await createMatchService(h.db).list(people[seat], modern, modern);
    expect(after.map(row => row.id)).toEqual(before.map(row => row.id));
    for (let i = 0; i < before.length; i++) {
      expect(matchSummarySchema.parse(after[i]), `${seat}: ${before[i]!.slug}`).toEqual(matchSummarySchema.parse(before[i]));
    }
    if (seat === 'owner') expect(after.find(row => row.id === matchIds[3])?.viewer.newPlayersToRate).toBe(1);
  }, 30_000);
  it.each(['suspended profile', 'missing sign-in', 'unrecorded attendance'] as const)('keeps privacy and attendance flags aligned for %s', async variant => {
    const savedPlayers = await h.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchIds[3]!));
    const savedAccounts = await h.db.select().from(accounts).where(eq(accounts.userId, people.dual));
    try {
      if (variant === 'suspended profile') await h.db.update(profiles).set({
        suspendedAt: at(-1)
      }).where(eq(profiles.userId, people.dual));
      if (variant === 'missing sign-in') await h.db.delete(accounts).where(eq(accounts.userId, people.dual));
      if (variant === 'unrecorded attendance') await h.db.update(matchPlayers).set({
        checkedInAt: null,
        attendance: 'unknown'
      }).where(eq(matchPlayers.matchId, matchIds[3]!));
      const before = await legacyMatchList(h.db, people.owner),
        after = await createMatchService(h.db).list(people.owner);
      expect(after.map(row => matchSummarySchema.parse(row))).toEqual(before.map(row => matchSummarySchema.parse(row)));
      if (variant === 'unrecorded attendance') expect(after.find(row => row.id === matchIds[3])).toMatchObject({
        attendanceUnrecorded: true,
        counts: {
          attended: 0
        }
      });
    } finally {
      await h.db.update(profiles).set({
        suspendedAt: null
      }).where(eq(profiles.userId, people.dual));
      if (variant === 'missing sign-in') await h.db.insert(accounts).values(savedAccounts);
      if (variant === 'unrecorded attendance') for (const player of savedPlayers) await h.db.update(matchPlayers).set({
        checkedInAt: player.checkedInAt,
        attendance: player.attendance
      }).where(eq(matchPlayers.id, player.id));
    }
  }, 30_000);
  it('measures the same approximately 15-match feed, retains one stamp, and has a fixed batch cost', async () => {
    const client = (h.db as unknown as {
      $client: {
        query: (...args: unknown[]) => Promise<unknown>;
      };
    }).$client;
    const spy = vi.spyOn(client, 'query');
    try {
      const probe = async (run: () => Promise<MatchSummary[]>) => {
        spy.mockClear();
        const start = performance.now();
        const rows = await run();
        return {
          rows,
          milliseconds: Math.round((performance.now() - start) * 100) / 100,
          queries: spy.mock.calls.length
        };
      };
      // Warm the same database paths before measuring either implementation.
      await legacyMatchList(h.db, people.owner);
      await createMatchService(h.db).list(people.owner);
      const old = await probe(() => legacyMatchList(h.db, people.owner));
      const lean = await probe(() => createMatchService(h.db).list(people.owner));
      expect(lean.rows.map(row => matchSummarySchema.parse(row))).toEqual(old.rows.map(row => matchSummarySchema.parse(row)));
      expect(lean.rows.filter(row => row.resultCardVersion !== null)).toHaveLength(1);
      expect(lean.queries).toBeLessThan(old.queries / 3);
      const small = await probe(() => loadMatchSummaries(h.db, [matchIds[0]!], people.owner, {
        stampedId: null,
        supportsTwoSidedResultDisputes: false
      }));
      const large = await probe(() => loadMatchSummaries(h.db, matchIds, people.owner, {
        stampedId: null,
        supportsTwoSidedResultDisputes: false
      }));
      expect(large.queries).toBe(small.queries);
      expect(large.queries).toBeLessThanOrEqual(15);
      spy.mockClear();
      const meStart = performance.now();
      await createPlayerService(h.db).getMine(people.owner);
      const coldMe = {
        queries: spy.mock.calls.length,
        milliseconds: Math.round((performance.now() - meStart) * 100) / 100
      };
      // The first /me allocates its missing invite code (four fixed statements).
      // Compare the existing OG-heal surcharge against the same warmed profile,
      // rather than comparing an initialized profile with an uninitialized one.
      spy.mockClear();
      const warmMeStart = performance.now();
      await createPlayerService(h.db).getMine(people.owner);
      const me = { queries: spy.mock.calls.length,
        milliseconds: Math.round((performance.now() - warmMeStart) * 100) / 100 };
      expect(me.queries).toBe(6);
      expect(coldMe.queries).toBe(me.queries + 4);
      vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2099-01-01T00:00:00Z');
      spy.mockClear();
      await createPlayerService(h.db).getMine(people.owner);
      const eligibleMe = {
        queries: spy.mock.calls.length,
        healStatements: spy.mock.calls.filter(([query]) => typeof query === 'string' && query.startsWith('update "profiles"') && query.includes('exists (')).length
      };
      expect(eligibleMe.healStatements).toBe(1);
      expect(eligibleMe.queries).toBe(me.queries + 1);
      const report = {
        base: '201dc17a',
        matches: lean.rows.length,
        before: {
          queries: old.queries,
          milliseconds: old.milliseconds
        },
        after: {
          queries: lean.queries,
          milliseconds: lean.milliseconds
        },
        batchOnly: {
          oneMatch: small.queries,
          sixteenMatches: large.queries
        },
        coldMe,
        me,
        eligibleMe,
        runtime: 'PGlite, same migrated disposable database, one warmed sample, excludes network latency'
      };
      console.log('LEAN_LIST_BENCHMARK', JSON.stringify(report));
      if (process.env.LEAN_LIST_BENCH_REPORT) await writeFile(process.env.LEAN_LIST_BENCH_REPORT, JSON.stringify(report, null, 2));
    } finally {
      spy.mockRestore();
      vi.unstubAllEnvs();
    }
  }, 30_000);
});
