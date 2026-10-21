import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@campus-ball/db';
import { ApiError } from '../errors';
const auth = vi.hoisted(() => vi.fn());
vi.mock('../http', async original => ({ ...await original<typeof import('../http')>(), requireUserId: auth }));
import { clockExpiry, matchReadGeneration, matchReadResponse, matchReadTag, matchingReadTag, MAX_VALIDATOR_MS } from './read-validator';

const NOW = Date.parse('2026-10-21T12:00:00Z');
const url = 'https://ball.example/api/matches/20000000-0000-4000-8000-000000000001';
const request = (headers: Record<string, string> = {}, path = url) => new Request(path, { headers });
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); auth.mockResolvedValue('viewer'); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

it.each([[{ generation: '42:43:42' }], { rows: [{ generation: '42:43:42' }] }])('accepts postgres-js and PGlite results', async result => {
  expect(await matchReadGeneration({ execute: vi.fn(async () => result) } as unknown as Db)).toBe('42:43:42');
});
it('does not turn an invalid generation into a permanent validator', async () => {
  await expect(matchReadGeneration({ execute: vi.fn(async () => [{}]) } as unknown as Db)).rejects.toThrow();
});

describe('private opaque validators', () => {
  it('accepts weak/strong and comma-list validators, never wildcards or forged expiry', () => {
    const tag = matchReadTag(request(), 'viewer', '42:42:', NOW + 60_000);
    expect(matchingReadTag(request({ 'If-None-Match': `"unrelated", ${tag}` }), 'viewer', '42:42:')).toBe(tag);
    expect(matchingReadTag(request({ 'If-None-Match': tag.slice(2) }), 'viewer', '42:42:')).toBe(tag.slice(2));
    const position = tag.length - 5;
    const forged = tag.slice(0, position) + (tag[position] === 'A' ? 'B' : 'A') + tag.slice(position + 1);
    expect(matchingReadTag(request({ 'If-None-Match': forged }), 'viewer', '42:42:')).toBeUndefined();
    expect(tag).not.toContain(String(NOW + 60_000));
    expect(tag).not.toContain('42:42:');
    expect(matchingReadTag(request({ 'If-None-Match': '*' }), 'viewer', '42:42:')).toBeUndefined();
  });
  it('binds the viewer, path, side, capabilities and deployment', () => {
    const tag = matchReadTag(request(), 'viewer', '42:42:', NOW + 60_000);
    const conditional = request({ 'If-None-Match': tag });
    expect(matchingReadTag(conditional, 'other-viewer', '42:42:')).toBeUndefined();
    expect(matchingReadTag(conditional, 'viewer', '43:43:')).toBeUndefined();
    expect(matchingReadTag(request({ 'If-None-Match': tag }, `${url}?sideSquadId=other`), 'viewer', '42:42:')).toBeUndefined();
    for (const name of ['X-Client-Build', 'X-Client-Platform', 'X-Client-Capabilities', 'X-App-Bundle-Sequence']) {
      expect(matchingReadTag(request({ 'If-None-Match': tag, [name]: 'changed' }), 'viewer', '42:42:')).toBeUndefined();
    }
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'new-deployment');
    expect(matchingReadTag(conditional, 'viewer', '42:42:')).toBeUndefined();
  });
  it('expires exactly at a time-dependent boundary', () => {
    const tag = matchReadTag(request(), 'viewer', '42:42:', NOW + 1);
    expect(matchingReadTag(request({ 'If-None-Match': tag }), 'viewer', '42:42:', NOW)).toBe(tag);
    expect(matchingReadTag(request({ 'If-None-Match': tag }), 'viewer', '42:42:', NOW + 1)).toBeUndefined();
  });
  it('bounds token size even when the database has many active transactions', () => {
    const tag = matchReadTag(request(), 'viewer', '42:10000:' + Array.from({ length: 10000 }, (_, index) => index).join(','), NOW + 60_000);
    expect(tag.length).toBeLessThan(200);
  });
});

it.each([
  { kickoff_at: '2026-10-21T12:31:00Z', duration_min: 180, status: 'live' },
  { kickoff_at: '2026-10-21T11:01:00Z', duration_min: 60, status: 'live' },
  { ended_at: '2026-10-21T11:56:00Z' },
  { ended_at: '2026-10-21T11:41:00Z' },
  { ratings_reveal_at: '2026-10-21T12:01:00Z' },
  { result_challenge_closes_at: '2026-10-21T12:01:00Z' },
  { cancelled_at: '2026-10-18T12:01:00Z' },
  { history_end: new Date('2026-10-21T12:01:00Z') },
])('expires before the next match, attendance, undo, reveal, result or history boundary: %j', metadata => {
  expect(clockExpiry(null, metadata, NOW)).toBe(NOW + 60_000);
});
it('uses exposed cooldown dates and bounds cache lifetime when nothing is due', () => {
  expect(clockExpiry({ viewer: { remindSquadAvailableAt: '2026-10-21T12:01:00Z' } }, null, NOW)).toBe(NOW + 60_000);
  expect(clockExpiry({}, null, NOW)).toBe(NOW + MAX_VALIDATOR_MS);
});
it('also invalidates one millisecond after inclusive time boundaries', () => {
  expect(clockExpiry({ kickoffAt: new Date(NOW + 30 * 60_000).toISOString(), durationMin: 180 }, null, NOW)).toBe(NOW + 1);
});

it('returns a private bodyless 304 after auth with one query and no payload build', async () => {
  const execute = vi.fn(async () => [{ generation: '42:42:' }]);
  const db = { execute } as unknown as Db;
  const build = vi.fn(async () => ({ value: 'full response' }));
  const full = await matchReadResponse(request(), build, db);
  execute.mockClear(); build.mockClear();
  const unchanged = await matchReadResponse(request({ 'If-None-Match': full.headers.get('ETag')! }), build, db);
  expect(unchanged.status).toBe(304);
  expect(await unchanged.text()).toBe('');
  expect(build).not.toHaveBeenCalled();
  expect(execute).toHaveBeenCalledTimes(1);
  expect(auth).toHaveBeenCalledTimes(2);
  expect(unchanged.headers.get('Cache-Control')).toContain('private');
  expect(unchanged.headers.get('CDN-Cache-Control')).toBe('no-store');
});

it('falls back to full responses on unsupported databases and preserves authorization errors', async () => {
  const db = { execute: vi.fn(async () => { throw new Error('not available'); }) } as unknown as Db;
  const build = vi.fn(async () => ({ value: 'fresh' }));
  const full = await matchReadResponse(request(), build, db);
  expect(full.status).toBe(200); expect(full.headers.has('ETag')).toBe(false);
  auth.mockRejectedValueOnce(new ApiError('unauthorized', 'Sign in'));
  const refused = await matchReadResponse(request({ 'If-None-Match': '*' }), build, db);
  expect(refused.status).toBe(401);
  expect(build).toHaveBeenCalledTimes(1);
});
