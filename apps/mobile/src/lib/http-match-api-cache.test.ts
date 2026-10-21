import { describe, expect, it, vi } from 'vitest';
import { createMockApi } from '@campus-ball/shared/mock';
import { matchSummarySchema, matchDetailSchema } from '@campus-ball/shared/contract';
import { createHttpMatchApi } from './http-match-api';

async function fixture() {
  const mock = createMockApi();
  const list = await mock.listMatches();
  const detail = await mock.getMatch(list[0]!.id);
  return { list: matchSummarySchema.array().parse(list), detail: matchDetailSchema.parse(detail) };
}
const notModified = () => new Response(null, { status: 304 });

describe('in-memory private match revalidation', () => {
  it('reuses a validated match list on 304 without parsing an empty body', async () => {
    const { list } = await fixture();
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json(list, { headers: { ETag: 'W/"list"' } }))
      .mockResolvedValueOnce(notModified());
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    const first = await api.listMatches();
    first[0]!.notes = 'caller changed its own object';
    expect(await api.listMatches()).toEqual(list);
    expect(fetcher.mock.calls[1]![1]).toMatchObject({ cache: 'no-store', headers: { 'If-None-Match': 'W/"list"' } });
  });
  it('keeps side-specific details and slug paths separate', async () => {
    const { detail } = await fixture();
    const fetcher = vi.fn().mockImplementation(async () => Response.json(detail, { headers: { ETag: 'W/"detail"' } }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.getMatch(detail.id, detail.squad.id);
    await api.getMatch(detail.id);
    await api.getMatchBySlug!(detail.slug);
    for (const call of fetcher.mock.calls) expect(call[1].headers['If-None-Match']).toBeUndefined();
    fetcher.mockResolvedValueOnce(notModified());
    expect(await api.getMatch(detail.id, detail.squad.id)).toEqual(detail);
    expect(fetcher.mock.calls[3]![1].headers['If-None-Match']).toBe('W/"detail"');
  });
  it('clears validators on mutations, cookie changes and capability changes', async () => {
    const { detail } = await fixture();
    let cookie = 'session-a';
    const capabilities = { 'X-Client-Capabilities': 'one' };
    const fetcher = vi.fn().mockImplementation(async () => Response.json(detail, { headers: { ETag: 'W/"detail"' } }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher, getCookie: () => cookie, clientBuildHeaders: capabilities });
    await api.getMatch(detail.id);
    cookie = 'session-b'; await api.getMatch(detail.id);
    capabilities['X-Client-Capabilities'] = 'two'; await api.getMatch(detail.id);
    await api.updateMatchDetails!(detail.id, { title: 'New title', notes: null });
    await api.getMatch(detail.id);
    for (const call of fetcher.mock.calls) expect(call[1].headers['If-None-Match']).toBeUndefined();
  });
  it('retries a cache-less 304 once without a validator', async () => {
    const { list } = await fixture();
    const fetcher = vi.fn().mockResolvedValueOnce(notModified()).mockResolvedValueOnce(Response.json(list));
    expect(await createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher }).listMatches()).toEqual(list);
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const call of fetcher.mock.calls) expect(call[1].headers['If-None-Match']).toBeUndefined();
  });
  it('never loops indefinitely on invalid 304s and never caches error/invalid data', async () => {
    const fetcher = vi.fn().mockResolvedValue(notModified());
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await expect(api.listMatches()).rejects.toThrow('no data'); expect(fetcher).toHaveBeenCalledTimes(2);
    fetcher.mockResolvedValueOnce(Response.json({ invalid: true }, { headers: { ETag: 'invalid' } }));
    await expect(api.listMatches()).rejects.toThrow();
    fetcher.mockResolvedValueOnce(Response.json({ error: 'unauthorized', message: 'Sign in' }, { status: 401 }));
    await expect(api.listMatches()).rejects.toThrow();
    expect(fetcher.mock.calls[3]![1].headers['If-None-Match']).toBeUndefined();
  });
  it('clears a previously cached payload after an authorization failure', async () => {
    const { list } = await fixture();
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json(list, { headers: { ETag: 'old' } }))
      .mockResolvedValueOnce(Response.json({ error: 'forbidden', message: 'No access' }, { status: 403 }))
      .mockResolvedValueOnce(Response.json(list));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.listMatches(); await expect(api.listMatches()).rejects.toThrow('No access');
    await api.listMatches();
    expect(fetcher.mock.calls[2]![1].headers['If-None-Match']).toBeUndefined();
  });
  it('does not reuse an in-flight 304 after a concurrent mutation invalidated its cache', async () => {
    const { list, detail } = await fixture();
    let complete: (response: Response) => void = () => undefined;
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json(list, { headers: { ETag: 'old' } }))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { complete = resolve; }))
      .mockResolvedValueOnce(Response.json(detail)).mockResolvedValueOnce(Response.json(list));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.listMatches(); const pending = api.listMatches();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await api.updateMatchDetails!(detail.id, { title: 'New title', notes: null });
    complete(notModified());
    expect(await pending).toEqual(list);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls[3]![1].headers['If-None-Match']).toBeUndefined();
  });
});
