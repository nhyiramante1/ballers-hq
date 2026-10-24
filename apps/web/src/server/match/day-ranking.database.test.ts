import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { dayRatingProfiles, events, matchPlayers, matches, profiles, ratingHistory, ratings, squadMembers, squads, users, venues } from '@campus-ball/db';
import { eq, sql } from 'drizzle-orm';
import { ratingStarsToEngineScore, revealedDayScore, formatRating100, settledArrivalRating } from '@campus-ball/shared/rating';
import { createMatchService } from './service';
import { loadDayRanking } from './day-ranking';
import { createPlayerService } from '../player/service';
import { loadPodiumCardData } from './podium-card';
import { loadResultCardData } from './result-card';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createElement } from 'react';
import { ImageResponse } from 'next/og';
import { PodiumPoster } from '@/og/PodiumPoster';
import { resultPosterBoldFont } from '@/og/result-poster-assets.server';
import { loadPodiumShirtSources } from '@/og/podium-assets.server';

describe('day ranking and rating privacy with real Postgres', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); });
  afterAll(async () => h?.close());

  async function seed() {
    const people = await h.db.insert(users).values(['Marcus Hale', 'Theo Brandt', 'Riley Chen', 'Miles Ferreira', 'Jaden MacCarthy', 'Sam Whitaker', 'Jonah Reyes', 'Ellis Park'].map(name => ({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com` }))).returning();
    await h.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name! })));
    const [squad] = await h.db.insert(squads).values({ name: 'Ranking Squad', normalizedHandle: crypto.randomUUID(), createdBy: people[0]!.id }).returning();
    await h.db.insert(squadMembers).values(people.map(person => ({ squadId: squad!.id, userId: person.id })));
    const [venue] = await h.db.insert(venues).values({ name: 'Test pitch', area: 'Local', lat: 1, lng: 1 }).returning();
    const now = new Date();
    const [match] = await h.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id, hostId: people[0]!.id, venueId: venue!.id,
      kickoffAt: new Date(now.getTime() - 26 * 3600000), durationMin: 60, minPlayers: 10, status: 'settled',
      ratingsRevealAt: new Date(now.getTime() - 10000), ratingsRevealedAt: new Date(now.getTime() - 1000) }).returning();
    const players = await h.db.insert(matchPlayers).values(people.map(person => ({ matchId: match!.id, userId: person.id, attendance: 'present' as const, rsvp: 'in' as const }))).returning();
    await h.db.insert(ratings).values(people.slice(0, 5).flatMap((person, i) => people.slice(5, i === 4 ? 6 : 8).map(voter => ({
      matchId: match!.id, raterId: voter.id, rateeId: person.id, overall: ratingStarsToEngineScore([4.3, 4.1, 4.1, 3.9, 5][i]!) }))));
    await h.db.insert(ratingHistory).values(people.slice(0, 4).map((person, i) => ({ matchId: match!.id, userId: person.id,
      before: 80, after: 81, matchScore: [86, 82, 82, 78][i]!, raterCount: 3 })));
    return { people, players, match: match! };
  }

  it('ranks with competition ties, puts rated-but-unqualified players last, and omits unrated players', async () => {
    const f = await seed();
    const detail = await createMatchService(h.db).get(f.match.id, f.people[0]!.id);
    expect(detail.dayRanking?.map(row => [row.rank, row.score])).toEqual([[1, 8.6], [2, 8.2], [2, 8.2], [4, 7.8], [null, null]]);
    expect(detail.dayRanking?.find(row => row.userId === f.people[0]!.id)?.isViewer).toBe(true);
    expect(detail.ratingReceived).toMatchObject({ status: 'revealed', averageStars: 4.3 });
    expect(detail.ratingReceived).not.toHaveProperty('adjustment');
    // personalRevealData uses this same helper and divides by ten for the card.
    const ownScore = detail.dayRanking!.find(row => row.isViewer)!.score!;
    expect(ownScore).toBeCloseTo(revealedDayScore(detail.ratingReceived)! / 10);
    expect(formatRating100(ownScore, 'ten')).toBe(formatRating100(revealedDayScore(detail.ratingReceived)));
  });

  it('uses saved engine inputs and before-ratings, falls back for legacy rows, with the same three queries', async () => {
    const f = await seed();
    await h.db.update(profiles).set({ rating: 95 });
    const inputs = [[86.75, 83], [82.5, 83], [82.49, 83]] as const;
    for (const [i, [score, before]] of inputs.entries()) await h.db.update(ratingHistory).set({ matchScore: score, before })
      .where(eq(ratingHistory.userId, f.people[i]!.id));
    await h.db.delete(ratingHistory).where(eq(ratingHistory.userId, f.people[3]!.id));
    await h.db.update(profiles).set({ rating: 83 }).where(eq(profiles.userId, f.people[3]!.id));
    const detail = await createMatchService(h.db).get(f.match.id, f.people[0]!.id);
    const select = vi.spyOn(h.db, 'select');
    try {
      const rows = await loadDayRanking(h.db, detail, f.people[0]!.id, new Date());
      expect(select).toHaveBeenCalledTimes(3); // ratings+history/profile join, preferences, audits
      expect(inputs.map((_, i) => rows!.find(r => r.userId === f.people[i]!.id)?.formDirection)).toEqual(['up', null, 'down']);
      expect(rows!.find(r => r.userId === f.people[3]!.id)?.formDirection).toBe('up');
      expect(rows!.find(r => r.userId === f.people[4]!.id)?.formDirection).toBeNull();
    } finally { select.mockRestore(); }
    await createPlayerService(h.db).update(f.people[0]!.id, { showDayRating: false });
    const hidden = await createMatchService(h.db).get(f.match.id, f.people[0]!.id);
    expect(hidden.dayRanking?.find(r => r.isViewer)).toMatchObject({ hidden: true, formDirection: null });
  });

  it('never sends another viewer a hidden score in detail, legacy recap, summary, list, or share DTOs', async () => {
    const f = await seed();
    const before = await loadPodiumCardData(h.db, f.match.slug);
    const saved = await createPlayerService(h.db).update(f.people[0]!.id, { showDayRating: false });
    expect(saved.showDayRating).toBe(false);
    const service = createMatchService(h.db);
    const detail = await service.get(f.match.id, f.people[1]!.id);
    expect(detail.dayRanking?.find(row => row.userId === f.people[0]!.id)).toMatchObject({ rank: 1, score: null, hidden: true, isViewer: false });
    expect(detail.recapRatings?.some(row => row.playerId === f.players[0]!.id)).toBe(false);
    expect(JSON.stringify(detail)).not.toContain('8.6');
    const list = await service.list(f.people[1]!.id);
    expect(JSON.stringify(list)).not.toContain('8.6');
    expect(list.every(row => !('dayRanking' in row) && !('recapRatings' in row))).toBe(true);
    const podium = await loadPodiumCardData(h.db, f.match.slug);
    expect(podium?.players.find(row => row.id === f.players[0]!.id)).toMatchObject({ rank: 1, dayRating: null });
    expect(podium?.players[0]?.adjustment).toBeUndefined();
    expect(podium?.version).not.toBe(before?.version);
    const result = await loadResultCardData(h.db, f.match.slug);
    expect(result?.mvp).toMatchObject({ name: f.people[0]!.name, score: null, dayRating: null });
    expect(JSON.stringify([podium, result])).not.toContain('8.6');
    const own = await service.get(f.match.id, f.people[0]!.id);
    expect(own.dayRanking?.find(row => row.isViewer)).toMatchObject({ rank: 1, score: 8.6, hidden: true });
    expect(own.ratingReceived).toMatchObject({ status: 'revealed', averageStars: 4.3 });
    expect((await createPlayerService(h.db).get(f.people[0]!.id, f.people[1]!.id))).not.toHaveProperty('showDayRating');
    if (process.env.DAY_RANKING_EVIDENCE_DIR) {
      await h.db.update(dayRatingProfiles).set({ showDayRating: false }).where(eq(dayRatingProfiles.userId, f.people[1]!.id));
      const card = (await loadPodiumCardData(h.db, f.match.slug))!;
      const shirtSources = await loadPodiumShirtSources(['black', 'white', 'green', 'blue', 'red', 'yellow']);
      await mkdir(process.env.DAY_RANKING_EVIDENCE_DIR, { recursive: true });
      for (const theme of ['light', 'dark'] as const) {
        const image = new ImageResponse(createElement(PodiumPoster, { card, theme, shirtSources }), {
          width: 1080, height: 1040, fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }],
        });
        await writeFile(join(process.env.DAY_RANKING_EVIDENCE_DIR, `podium-${theme}.png`), Buffer.from(await image.arrayBuffer()));
      }
      if (process.env.DAY_RANKING_FIXTURE_DIR) {
        await mkdir(process.env.DAY_RANKING_FIXTURE_DIR, { recursive: true });
        await writeFile(join(process.env.DAY_RANKING_FIXTURE_DIR, 'match.json'), JSON.stringify(await service.get(f.match.id, f.people[0]!.id)));
        await writeFile(join(process.env.DAY_RANKING_FIXTURE_DIR, 'profile.json'), JSON.stringify(await createPlayerService(h.db).getMine(f.people[0]!.id)));
      }
    }
  });

  it('uses the recorded lateness-adjusted engine value, not the raw day mean', async () => {
    const f = await seed();
    const audit = settledArrivalRating({ rawEngineScore: 88, raterCount: 3, kickoffAt: f.match.kickoffAt,
      checkedInAt: new Date(f.match.kickoffAt.getTime() + 60 * 60_000), attendance: 'late',
      firstCommittedAt: new Date(f.match.kickoffAt.getTime() - 60 * 60_000) });
    expect(audit.adjustedEngineScore).toBeLessThan(84.5);
    await h.db.insert(events).values({ matchId: f.match.id, kind: 'rating.lateness.applied',
      payload: { revision: 1, players: { [f.people[0]!.id]: audit } } });
    await h.db.update(ratingHistory).set({ before: 85, matchScore: audit.adjustedEngineScore })
      .where(eq(ratingHistory.userId, f.people[0]!.id));
    const detail = await createMatchService(h.db).get(f.match.id, f.people[0]!.id);
    expect(detail.dayRanking?.find(row => row.isViewer)).toMatchObject({ score: audit.adjustedDayScore / 10, formDirection: 'down' });
  });

  it('requires an actual reveal marker, not merely a scheduled or future reveal', async () => {
    const f = await seed();
    for (const marker of [null, new Date(Date.now() + 60000)]) {
      await h.db.update(matches).set({ ratingsRevealedAt: marker }).where(eq(matches.id, f.match.id));
      expect((await createMatchService(h.db).get(f.match.id, f.people[0]!.id)).dayRanking).toBeNull();
    }
  });

  it('keeps normal reads and writes working before migration, defaults on, and refuses an unpersistable privacy change', async () => {
    const f = await seed();
    await h.db.execute(sql`alter table profiles drop column show_day_rating`);
    try {
      const service = createPlayerService(h.db);
      expect((await service.getMine(f.people[0]!.id)).showDayRating).toBe(true);
      await expect(service.update(f.people[0]!.id, { showDayRating: false, displayName: 'Must not persist' })).rejects.toMatchObject({ code: 'validation_failed' });
      expect((await service.getMine(f.people[0]!.id)).displayName).toBe(f.people[0]!.name);
      expect((await service.update(f.people[0]!.id, { nickname: 'Captain' })).nickname).toBe('Captain');
      expect((await createMatchService(h.db).get(f.match.id, f.people[1]!.id)).dayRanking?.[0]?.score).toBe(8.6);
      expect((await loadPodiumCardData(h.db, f.match.slug))?.players[0]?.dayRating).toBe(8.6);
      const [newUser] = await h.db.insert(users).values({ id: crypto.randomUUID(), name: 'New', email: `${crypto.randomUUID()}@example.com` }).returning();
      await h.db.insert(profiles).values({ userId: newUser!.id, displayName: 'New' });
    } finally { await h.db.execute(sql`alter table profiles add column show_day_rating boolean not null default true`); }
  });
});
