import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { dayRatingProfiles, matches, matchPlayers, profiles, ratings, squads, users, venues } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { renderToStaticMarkup } from 'react-dom/server';
import { performance } from 'node:perf_hooks';
import { mkdir, writeFile } from 'node:fs/promises';
import { loadGameTeamCard } from './team-of-the-game-card';
import { TeamOfTheGamePoster } from '@/og/TeamOfTheGamePoster';
import { GET } from '@/app/api/og/match/[slug]/team-of-the-game/route';

const cache = vi.hoisted(() => ({ db: null as unknown, values: new Map<string, Promise<string>>(), renders: 0 }));
vi.mock('@campus-ball/db', async original => ({ ...await original<typeof import('@campus-ball/db')>(), getDb: () => cache.db }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => Promise<string>, key: string[]) => () => {
  const id = JSON.stringify(key);
  if (!cache.values.has(id)) { cache.renders++; cache.values.set(id, fn()); }
  return cache.values.get(id)!;
} }));
let h: TestDatabase;
beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); cache.db = h.db; cache.values.clear(); cache.renders = 0; });
afterAll(async () => h?.close());

async function seed(count = 14) {
  const people = await h.db.insert(users).values(Array.from({ length: count + 3 }, (_, i) => ({ id: crypto.randomUUID(), name: `Player ${i}`, email: `${crypto.randomUUID()}@example.test` }))).returning();
  await h.db.insert(profiles).values(people.map((p, i) => ({ userId: p.id, displayName: p.name!, visibility: 'public' as const, jerseyNo: i + 1, positions: ['mid'] as ['mid'] })));
  const [squad] = await h.db.insert(squads).values({ name: 'Team Image FC', normalizedHandle: crypto.randomUUID(), createdBy: people[0]!.id }).returning();
  const [venue] = await h.db.insert(venues).values({ name: 'Share Field', area: 'Campus', lat: 1, lng: 1 }).returning();
  const now = new Date();
  const [match] = await h.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id, hostId: people[0]!.id, venueId: venue!.id,
    kickoffAt: new Date(now.getTime() - 30 * 3600000), durationMin: 60, minPlayers: 2, status: 'settled', ratingsRevealedAt: new Date(now.getTime() - 1000) }).returning();
  await h.db.insert(matchPlayers).values(people.slice(0, count).map((p, i) => ({ matchId: match!.id, userId: p.id,
    isVerified: true, rsvp: 'in' as const, attendance: 'present' as const, team: 'a' as const,
    lineupPosition: (['gk', 'def', 'def', 'mid', 'mid', 'mid', 'fwd'] as const)[i % 7]!, lineupOrdinal: i + 1 })));
  await h.db.insert(ratings).values(people.slice(0, count).flatMap((p, i) => people.slice(count).map(rater => ({ matchId: match!.id, rateeId: p.id, raterId: rater.id, overall: 99 - i }))));
  return { match: match!, people };
}

it('builds an anonymous current version in exactly one query, without hidden scores or a viewer star', async () => {
  const f = await seed();
  await h.db.update(dayRatingProfiles).set({ showDayRating: false }).where(eq(dayRatingProfiles.userId, f.people[0]!.id));
  const client = (h.db as unknown as { $client: { query: (...args: unknown[]) => unknown } }).$client;
  const spy = vi.spyOn(client, 'query');
  const card = await loadGameTeamCard(h.db, f.match.slug);
  expect(spy).toHaveBeenCalledOnce(); spy.mockRestore();
  expect(card?.players).toHaveLength(7);
  expect(card?.players.find(player => player.name === 'Player 0')?.score).toBeNull();
  expect(card?.version).toMatch(/^tg3-/);
  const html = renderToStaticMarkup(<TeamOfTheGamePoster card={card!} theme="light" shirtSources={{}} turfSource="data:image/png;base64," />);
  expect(html).not.toContain('★');
  expect(html).not.toContain('GK · 100');
  expect(card).not.toHaveProperty('half');
});

it('invalidates every rendered input, and refuses pre-reveal, future-reveal and not-played matches', async () => {
  const f = await seed(4);
  const initial = await loadGameTeamCard(h.db, f.match.slug);
  expect(initial).not.toHaveProperty('half');
  await h.db.update(profiles).set({ displayName: 'Changed name' }).where(eq(profiles.userId, f.people[0]!.id));
  const renamed = await loadGameTeamCard(h.db, f.match.slug); expect(renamed?.version).not.toBe(initial?.version);
  let previous = renamed!.version;
  for (const patch of [{ jerseyNo: 42 }, { positions: ['fwd'] as ['fwd'] }]) {
    await h.db.update(profiles).set(patch).where(eq(profiles.userId, f.people[0]!.id));
    // Played position takes precedence over preferred position, so an unrendered preference need not change the URL.
    const next = await loadGameTeamCard(h.db, f.match.slug);
    if ('jerseyNo' in patch) expect(next!.version).not.toBe(previous);
    else expect(next!.version).toBe(previous);
    previous = next!.version;
  }
  for (const patch of [{ teamAColour: 'blue' as const }, { kickoffAt: new Date(f.match.kickoffAt.getTime() - 60000) }]) {
    await h.db.update(matches).set(patch).where(eq(matches.id, f.match.id));
    const next = await loadGameTeamCard(h.db, f.match.slug); expect(next!.version).not.toBe(previous); previous = next!.version;
  }
  await h.db.update(venues).set({ name: 'Changed field' }).where(eq(venues.id, f.match.venueId));
  const moved = await loadGameTeamCard(h.db, f.match.slug); expect(moved!.version).not.toBe(previous);
  await h.db.update(dayRatingProfiles).set({ showDayRating: false }).where(eq(dayRatingProfiles.userId, f.people[0]!.id));
  expect((await loadGameTeamCard(h.db, f.match.slug))?.version).not.toBe(moved?.version);
  for (const marker of [null, new Date(Date.now() + 60000)]) {
    await h.db.update(matches).set({ ratingsRevealedAt: marker }).where(eq(matches.id, f.match.id));
    expect(await loadGameTeamCard(h.db, f.match.slug)).toBeNull();
  }
  await h.db.update(matches).set({ ratingsRevealedAt: f.match.ratingsRevealedAt, cancelledAt: new Date() }).where(eq(matches.id, f.match.id));
  expect(await loadGameTeamCard(h.db, f.match.slug)).toBeNull();
});

it('renders once per version/theme, revalidates in one query, and never re-renders stale or not-played versions', async () => {
  const f = await seed();
  const context = { params: Promise.resolve({ slug: f.match.slug }) };
  const root = `http://localhost/api/og/match/${f.match.slug}/team-of-the-game?theme=light`;
  const resolve = await GET(new Request(root), context);
  expect(resolve.status).toBe(307); expect(cache.renders).toBe(0);
  const url = resolve.headers.get('location')!;
  for (const old of ['tg1-', 'tg2-']) expect((await GET(new Request(url.replace('tg3-', old)), context)).status).toBe(404);
  expect(cache.renders).toBe(0);
  const [png, concurrent] = await Promise.all([GET(new Request(url), context), GET(new Request(url), context)]);
  expect(concurrent.status).toBe(200);
  expect(png.status).toBe(200); expect(cache.renders).toBe(1);
  const bytes = Buffer.from(await png.arrayBuffer()); expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.headers.get('cache-control')).not.toContain('immutable');
  expect(png.headers.get('vercel-cdn-cache-control')).toContain('3600');
  const client = (h.db as unknown as { $client: { query: (...args: unknown[]) => unknown } }).$client;
  const spy = vi.spyOn(client, 'query');
  expect((await GET(new Request(url), context)).status).toBe(200); expect(spy).toHaveBeenCalledOnce(); spy.mockRestore();
  expect(cache.renders).toBe(1);
  expect((await GET(new Request(url, { headers: { 'if-none-match': png.headers.get('etag')! } }), context)).status).toBe(304);
  await h.db.update(dayRatingProfiles).set({ showDayRating: false }).where(eq(dayRatingProfiles.userId, f.people[0]!.id));
  expect((await GET(new Request(url), context)).status).toBe(404); expect(cache.renders).toBe(1);
  await h.db.update(matches).set({ cancelledAt: new Date() }).where(eq(matches.id, f.match.id));
  expect((await GET(new Request(url), context)).status).toBe(404); expect(cache.renders).toBe(1);
  if (process.env.GAME_TEAM_PROOF_DIR) { await mkdir(process.env.GAME_TEAM_PROOF_DIR, { recursive: true }); await writeFile(`${process.env.GAME_TEAM_PROOF_DIR}/share-light.png`, bytes); }
}, 30000);

it('reports warmed one-query version-check cost without treating local timing as production CPU', async () => {
  const f = await seed(); await loadGameTeamCard(h.db, f.match.slug);
  const start = performance.now(), cpu = process.cpuUsage();
  for (let i = 0; i < 20; i++) await loadGameTeamCard(h.db, f.match.slug);
  const used = process.cpuUsage(cpu);
  const measurement = { roster: 14, samples: 20, queriesPerView: 1,
    localMeanMs: (performance.now() - start) / 20, localMeanCpuMs: (used.user + used.system) / 1000 / 20 };
  console.log('GAME_TEAM_VERSION_CHECK', JSON.stringify(measurement));
  if (process.env.GAME_TEAM_PROOF_DIR) {
    await mkdir(process.env.GAME_TEAM_PROOF_DIR, { recursive: true });
    await writeFile(`${process.env.GAME_TEAM_PROOF_DIR}/version-check.json`, `${JSON.stringify(measurement, null, 2)}\n`);
  }
});

it.each(['light', 'dark'] as const)('captures the real anonymous share image with a hidden score (%s)', async theme => {
  const f = await seed();
  await h.db.update(dayRatingProfiles).set({ showDayRating: false }).where(eq(dayRatingProfiles.userId, f.people[0]!.id));
  const card = await loadGameTeamCard(h.db, f.match.slug);
  expect(card?.players.find(player => player.name === 'Player 0')?.score).toBeNull();
  const url = `http://localhost/api/og/match/${f.match.slug}/team-of-the-game?theme=${theme}&v=${card!.version}`;
  const response = await GET(new Request(url), { params: Promise.resolve({ slug: f.match.slug }) });
  expect(response.status).toBe(200);
  if (process.env.GAME_TEAM_PROOF_DIR) {
    await mkdir(process.env.GAME_TEAM_PROOF_DIR, { recursive: true });
    await writeFile(`${process.env.GAME_TEAM_PROOF_DIR}/share-${theme}.png`, Buffer.from(await response.arrayBuffer()));
  }
}, 30000);
