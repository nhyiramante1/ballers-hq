import { beforeEach, expect, it, vi } from 'vitest';
import { createFixtureState, createMockApi } from '@campus-ball/shared/mock';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), list: vi.fn(), execute: vi.fn() }));
vi.mock('@/server/http', async original => ({ ...await original<typeof import('@/server/http')>(), requireUserId: mocks.auth }));
vi.mock('@campus-ball/db', async original => ({ ...await original<typeof import('@campus-ball/db')>(), getDb: () => ({ execute: mocks.execute }) }));
vi.mock('@/server/match/service', () => ({ createMatchService: () => ({ list: mocks.list }) }));
import { GET } from './route';

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue(createFixtureState().currentUserId);
  mocks.list.mockResolvedValue(await createMockApi().listMatches());
  mocks.execute.mockResolvedValue([{ generation: '42:42:' }]);
});

it('returns 304 without rebuilding the match list', async () => {
  const url = 'https://ball.example/api/matches';
  const first = await GET(new Request(url, { headers: { 'X-Client-Platform': 'web' } }));
  expect(first.status).toBe(200); expect(first.headers.get('ETag')).toBeTruthy();
  mocks.list.mockClear(); mocks.execute.mockClear();
  const cached = await GET(new Request(url, { headers: { 'X-Client-Platform': 'web', 'If-None-Match': first.headers.get('ETag')! } }));
  expect(cached.status).toBe(304); expect(await cached.text()).toBe('');
  expect(mocks.list).not.toHaveBeenCalled(); expect(mocks.execute).toHaveBeenCalledTimes(1);
});

it('rebuilds after a write or capability change', async () => {
  const url = 'https://ball.example/api/matches';
  const first = await GET(new Request(url));
  mocks.execute.mockResolvedValue([{ generation: '43:43:' }]);
  const next = await GET(new Request(url, { headers: { 'If-None-Match': first.headers.get('ETag')! } }));
  expect(next.status).toBe(200); expect(next.headers.get('ETag')).not.toBe(first.headers.get('ETag'));
  mocks.execute.mockResolvedValue([{ generation: '42:42:' }]);
  expect((await GET(new Request(url, { headers: { 'X-Client-Build': '20', 'If-None-Match': first.headers.get('ETag')! } }))).status).toBe(200);
  expect(mocks.list).toHaveBeenCalledTimes(3);
});
