import { describe, expect, it, vi } from 'vitest';
import { createFixtureState } from '@campus-ball/shared/mock';
import { createHttpMatchApi } from './http-match-api';

describe('createHttpMatchApi', () => {
  it('calls the contract route with credentials and validates the response', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example/', fetcher });

    await expect(api.getMatch(match.id)).resolves.toEqual(match);
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}`,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('posts JSON mutations to the contract route', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.setRsvp(match.id, { rsvp: 'conditional' });

    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}/rsvp`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ rsvp: 'conditional' }),
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('posts an atomic host drop-and-transfer to the contract route', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.transferHost(match.id, { nomineeId: null });

    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}/host/transfer`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ nomineeId: null }),
      }),
    );
  });

  it('preserves a contract error code from a failed response', async () => {
    const fetcher = vi.fn(async () => Response.json(
      { error: 'match_cancelled', message: 'This match was cancelled' },
      { status: 409 },
    ));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.setRsvp(crypto.randomUUID(), { rsvp: 'in' })).rejects.toMatchObject({
      code: 'match_cancelled',
    });
  });

  it('rejects a successful response that violates the contract', async () => {
    const fetcher = vi.fn(async () => Response.json({ id: 'not-a-match' }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.getMatch(crypto.randomUUID())).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });
});
