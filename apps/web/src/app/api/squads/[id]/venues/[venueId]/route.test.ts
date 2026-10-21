import { describe, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ remove: vi.fn(), user: vi.fn() }));
vi.mock('@campus-ball/db', () => ({ getDb: () => 'db' }));
vi.mock('@/server/http', async original => ({ ...(await original<typeof import('@/server/http')>()), requireUserId: seams.user }));
vi.mock('@/server/venue/service', () => ({ removeSquadVenue: seams.remove }));
import { DELETE } from './route';
const id = '60000000-0000-4000-8000-000000000001', venueId = '70000000-0000-4000-8000-000000000001';
describe('DELETE squad pitch', () => {
  it('uses authenticated identity and validates both scoped ids', async () => {
    seams.user.mockResolvedValue('viewer'); seams.remove.mockResolvedValue([]);
    const response = await DELETE(new Request('https://ball.example', { method: 'DELETE' }), { params: Promise.resolve({ id, venueId }) });
    expect(response.status).toBe(200);
    expect(seams.remove).toHaveBeenCalledWith('db', { squadId: id, venueId, userId: 'viewer' });
    await expect(response.json()).resolves.toEqual([]);
    seams.remove.mockClear();
    const invalid = await DELETE(new Request('https://ball.example', { method: 'DELETE' }), { params: Promise.resolve({ id, venueId: 'invalid' }) });
    expect(invalid.status).toBe(422); expect(seams.remove).not.toHaveBeenCalled();
  });
});
