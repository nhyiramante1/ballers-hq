import { createMockApi, createFixtureState } from '@campus-ball/shared/mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ vouch: vi.fn(), correct: vi.fn(), user: vi.fn(), detail: null as unknown }));
vi.mock('@campus-ball/db', () => ({ getDb: () => 'db' }));
vi.mock('@/server/http', async original => ({ ...(await original<typeof import('@/server/http')>()), requireUserId: seams.user }));
vi.mock('@/server/match/attendance', () => ({ vouchAttendance: seams.vouch, correctVouchedArrival: seams.correct, undoAttendanceVouch: vi.fn() }));
vi.mock('@/server/match/service', () => ({ createMatchService: () => ({ get: async () => seams.detail }) }));
import { POST, PATCH } from './route';
const id = '10000000-0000-4000-8000-000000000321', playerId = '50000000-0000-4000-8000-000000000321';
const context = { params: Promise.resolve({ id, playerId }) }, arrivedAt = '2026-10-20T21:00:00Z';
beforeEach(async () => { vi.clearAllMocks(); seams.user.mockResolvedValue('controller'); const seed = createFixtureState(); seams.detail = await createMockApi(seed).getMatch(seed.matches[0]!.id); });
describe('vouch arrival wire input', () => {
  it('accepts an old POST with no body', async () => {
    await POST(new Request('https://ball.example', { method: 'POST' }), context);
    expect(seams.vouch).toHaveBeenCalledWith('db', { matchId: id, playerId, reporterId: 'controller' });
  });
  it('passes the explicit ISO time to POST and PATCH', async () => {
    for (const [method, handler, target] of [['POST', POST, seams.vouch], ['PATCH', PATCH, seams.correct]] as const) {
      await handler(new Request('https://ball.example', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ arrivedAt }) }), context);
      expect(target).toHaveBeenCalledWith('db', expect.objectContaining({ arrivedAt: new Date(arrivedAt), reporterId: 'controller' }));
    }
  });
  it('refuses missing correction times and malformed timestamps before mutation', async () => {
    for (const input of [{}, { arrivedAt: 'not a date' }]) {
      const result = await PATCH(new Request('https://ball.example', { method: 'PATCH', body: JSON.stringify(input) }), context);
      expect(result.status).toBe(422);
    }
    expect(seams.correct).not.toHaveBeenCalled();
  });
});
