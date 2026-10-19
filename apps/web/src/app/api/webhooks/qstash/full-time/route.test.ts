import { beforeEach, describe, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ getDb: vi.fn(), handle: vi.fn(), client: vi.fn() }));
vi.mock('@campus-ball/db', () => ({ getDb: seams.getDb }));
vi.mock('@/server/qstash/full-time', () => ({ parseFullTimeJob: JSON.parse, handleFullTimeJob: seams.handle }));
vi.mock('@/server/qstash/client', () => ({ qstashClientFromEnv: seams.client }));
import { POST } from './route';

describe('automatic full-time authentication boundary', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('refuses unsigned requests before reading or mutating a match', async () => {
    const response = await POST(new Request('https://ball.example/api/webhooks/qstash/full-time', {
      method: 'POST', body: JSON.stringify({ matchId: 'x', kind: 'automatic_full_time', scheduledFor: new Date().toISOString() }),
    }));
    expect(response.status).toBe(401);
    expect(seams.getDb).not.toHaveBeenCalled();
    expect(seams.handle).not.toHaveBeenCalled();
  });
});
