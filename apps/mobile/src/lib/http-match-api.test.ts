import { describe, expect, it, vi } from 'vitest';

import { isMissingFailure } from '@/view-models/load-failure';
import { matchDetailSchema } from '@campus-ball/shared/contract';
import { createFixtureState, createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';
import { createHttpMatchApi } from './http-match-api';
import { appMutationPending } from './app-update-safety';

describe('createHttpMatchApi', () => {
  it('keeps invite-code attribution on the session-owned referral endpoint', async () => {
    const summary = { available: true, code: 'ABC234', qualifiedCount: 0, canApply: true, attributed: false };
    const fetcher = vi.fn(async () => Response.json(summary));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    expect(await api.referral()).toEqual(summary);
    await api.applyReferral({ code: 'DEF567' });
    expect(fetcher).toHaveBeenLastCalledWith('https://ball.example/api/me/referral', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ code: 'DEF567' }),
    }));
  });
  it('changes location only through the dedicated PATCH route, never the legacy details route', async () => {
    const mock = createMockApi(); const [listed] = await mock.listMatches();
    const detail = await mock.getMatch(listed.id);
    const fetcher = vi.fn(async () => Response.json(detail));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.updateMatchVenue(detail.id, { venueId: detail.venue.id });
    expect(fetcher).toHaveBeenCalledWith(`https://ball.example/api/matches/${detail.id}/venue`, expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ venueId: detail.venue.id }),
    }));
    fetcher.mockResolvedValueOnce(Response.json({ error: { code: 'not_found', message: 'Not found' } }, { status: 404 }));
    await expect(api.updateMatchVenue(detail.id, { venueId: detail.venue.id })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('blocks foreground reloads until a real write finishes, including failure cleanup', async () => {
    let rejectRequest: (error: Error) => void = () => undefined;
    const fetcher = vi.fn(() => new Promise<Response>((_resolve, reject) => { rejectRequest = reject; }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    expect(appMutationPending()).toBe(false);
    const request = api.setRsvp('match-id', { rsvp: 'in' });
    const assertion = expect(request).rejects.toThrow();
    expect(appMutationPending()).toBe(true);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalled());
    rejectRequest(new Error('offline'));
    await assertion;
    expect(appMutationPending()).toBe(false);
  });

  it('keeps every competition read and write on C1 contract routes', async () => {
    const mock = createMockApi(createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z')));
    const competitions = await mock.listCompetitions!();
    const competition = competitions[0]!;
    const detail = await mock.getCompetition!(competition.id);
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json(url.endsWith('/api/competitions') && init?.method !== 'POST'
        ? competitions
        : detail);
    });
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    const entry = competition.entries[0]!;
    const fixture = detail.fixtures[0]!;
    const create = { name: 'Campus Cup', format: 'knockout' as const,
      squadIds: competition.entries.map(candidate => candidate.squadId) };
    const schedule = { round: 2, fixtures: [{
      kickoffAt: '2026-09-28T20:00:00.000Z',
      venueId: '10000000-0000-4000-8000-000000000003',
    }] };

    await api.listCompetitions!();
    await api.getCompetition!(competition.id);
    await api.createCompetition!(create);
    await api.respondCompetitionEntry!(competition.id, entry.squadId, { accept: true });
    await api.scheduleCompetitionRound!(competition.id, schedule);
    await api.setCompetitionTiebreak!(fixture.matchId, { winnerSquadId: fixture.homeSquadId });

    expect(calls.map(({ url, init }) => [url, init?.method ?? 'GET'])).toEqual([
      ['https://ball.example/api/competitions', 'GET'],
      [`https://ball.example/api/competitions/${competition.id}`, 'GET'],
      ['https://ball.example/api/competitions', 'POST'],
      [`https://ball.example/api/competitions/${competition.id}/entries/${entry.squadId}`, 'POST'],
      [`https://ball.example/api/competitions/${competition.id}/rounds`, 'POST'],
      [`https://ball.example/api/competition-fixtures/${fixture.matchId}/tiebreak`, 'POST'],
    ]);
    expect(calls.slice(2).map(({ init }) => JSON.parse(String(init?.body)))).toEqual([
      create, { accept: true }, schedule, { winnerSquadId: fixture.homeSquadId },
    ]);
  });

  it('uses the dedicated off-app path rather than silently stripping a label on older servers', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    const input = { venueId: match.venue.id, kickoffAt: match.kickoffAt, durationMin: 90, minPlayers: 4, maxPlayers: null, teamMode: 'none' as const, requiredRoles: [], notes: null, opponentName: 'Northside FC' };
    await api.createMatch(input);
    expect(fetcher).toHaveBeenCalledWith('https://ball.example/api/matches/off-app', expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }));
  });
  it('calls the contract route with credentials and validates the response', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example/', fetcher });

    await expect(api.getMatch(match.id)).resolves.toEqual(matchDetailSchema.parse(match));
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}`,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('marks rate-screen loads and never reuses conditional read validators for them', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing fixture');
    const fetcher = vi.fn(async () => Response.json(match, { headers: { ETag: '"seen"' } }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.getMatch(match.id, undefined, { ratingScreen: true });
    await api.getMatch(match.id, undefined, { ratingScreen: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetcher.mock.calls as unknown as [string, RequestInit][]) {
      expect(url).toContain('?ratingScreen=1');
      expect(new Headers(init.headers).has('If-None-Match')).toBe(false);
    }
  });

  it('attaches the persisted server cookie on native requests', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const getCookie = vi.fn(() => 'better-auth.session_token=server-issued-token');
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher, getCookie });

    await api.getMatch(match.id);

    expect(getCookie).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}`,
      expect.objectContaining({
        credentials: 'omit',
        headers: { Cookie: 'better-auth.session_token=server-issued-token' },
      }),
    );
  });

  it('reads the latest persisted cookie for every request', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const getCookie = vi
      .fn<() => string>()
      .mockReturnValueOnce('better-auth.session_token=first')
      .mockReturnValueOnce('better-auth.session_token=refreshed');
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher, getCookie });

    await api.getMatch(match.id);
    await api.getMatch(match.id);

    expect(getCookie).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      `https://ball.example/api/matches/${match.id}`,
      expect.objectContaining({ headers: { Cookie: 'better-auth.session_token=first' } }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `https://ball.example/api/matches/${match.id}`,
      expect.objectContaining({ headers: { Cookie: 'better-auth.session_token=refreshed' } }),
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

  it('forwards explicit read context on ID and slug without changing context-free URLs', async () => {
    const match = createFixtureState().matches[0]!;
    const fetcher = vi.fn(async (_url: string) => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await api.getMatch(match.id, match.squad.id);
    await api.getMatchBySlug(match.slug, match.squad.id);
    await api.getMatchBySlug(match.slug);
    expect(fetcher.mock.calls.map(call => call[0])).toEqual([
      `https://ball.example/api/matches/${match.id}?sideSquadId=${match.squad.id}`,
      `https://ball.example/api/matches/by-slug/${match.slug}?sideSquadId=${match.squad.id}`,
      `https://ball.example/api/matches/by-slug/${match.slug}`,
    ]);
  });

  it('keeps all item-10 writes side/revision explicit, and legacy acceptance body empty', async () => {
    const match = createFixtureState().matches[0]!;
    const profile = await createMockApi().me();
    const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith('/me/lineup-view') ? profile : match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    const side = { sideSquadId: match.squad.id, expectedRevision: 4, expectedSettingsRevision: 3 };
    const save = { ...side, assignments: [] };
    const sharing = { sideSquadId: match.squad.id, expectedSettingsRevision: 3, shareLineupWithOpponent: false };
    const view = { sideSquadId: match.squad.id, expectedPreferenceRevision: 2, mode: null };
    const account = { expectedPreferenceRevision: 2, mode: 'ours' as const };
    const acceptance = { awayMinPlayers: 5, shareLineupWithOpponent: false };
    const result = { kind: 'score' as const, expectedRevision: 0, homeScore: 2, awayScore: 1 };
    await api.generateSideLineup(match.id, side);
    await api.saveSideLineup(match.id, save);
    await api.updateSideSharing(match.id, sharing);
    await api.updateMatchLineupView(match.id, view);
    await api.updateAccountLineupView(account);
    await api.acceptSquadMatch(match.id, acceptance);
    await api.acceptSquadMatch(match.id);
    await api.reportMatchResult(match.id, result);
    await api.disputeMatchResult(match.id, { expectedRevision: 1 });
    await api.withdrawMatchResultDispute(match.id, { expectedRevision: 2 });
    const calls = [
      [`/api/matches/${match.id}/lineup/side/generate`, 'POST', side],
      [`/api/matches/${match.id}/lineup/side`, 'PUT', save],
      [`/api/matches/${match.id}/lineup/sharing`, 'PUT', sharing],
      [`/api/matches/${match.id}/lineup/view`, 'PUT', view],
      ['/api/me/lineup-view', 'PUT', account],
      [`/api/matches/${match.id}/opponent/accept`, 'POST', acceptance],
      [`/api/matches/${match.id}/opponent/accept`, 'POST', {}],
      [`/api/matches/${match.id}/result`, 'POST', result],
      [`/api/matches/${match.id}/result/dispute`, 'POST', { expectedRevision: 1 }],
      [`/api/matches/${match.id}/result/dispute/withdraw`, 'POST', { expectedRevision: 2 }],
    ];
    for (const [index, [path, method, body]] of calls.entries()) {
      expect(fetcher).toHaveBeenNthCalledWith(index + 1, `https://ball.example${path}`,
        expect.objectContaining({ method, body: JSON.stringify(body), credentials: 'include' }));
    }
  });

  it('sends the represented squad when a dual controller cancels', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const input = { actingSquadId: match.squad.id };
    const fetcher = vi.fn(async () => Response.json({ ...match, status: 'cancelled' }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.cancelMatch(match.id, input);

    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}/cancel`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }),
    );
  });

  it('forwards the selected squad when calling ball', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const input = {
      squadId: match.squad.id,
      venueId: match.venue.id,
      kickoffAt: match.kickoffAt,
      durationMin: 90,
      minPlayers: 10,
      maxPlayers: 14,
      teamMode: 'auto' as const,
      requiredRoles: ['ball' as const],
      notes: null,
    };
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.createMatch(input);

    expect(fetcher).toHaveBeenCalledWith(
      'https://ball.example/api/matches',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }),
    );
  });

  it('loads the bounded suggestions resource before an opponent search', async () => {
    const homeSquadId = crypto.randomUUID();
    const suggestion = {
      id: crypto.randomUUID(),
      name: 'Eastside United',
      handle: 'eastside-united',
      crest: null,
      memberCount: 8,
      reason: 'recent' as const,
    };
    const fetcher = vi.fn(async () => Response.json([suggestion]));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.suggestSquadOpponents(homeSquadId)).resolves.toEqual([suggestion]);
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/squads/${homeSquadId}/opponents/suggestions`,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('checks a typed off-app name against the authenticated squad suggestions resource', async () => {
    const homeSquadId = crypto.randomUUID();
    const candidate = {
      id: crypto.randomUUID(),
      name: 'Unatletico Madrid',
      handle: 'unatletico-madrid',
      crest: null,
      memberCount: 4,
      reason: 'close' as const,
    };
    const fetcher = vi.fn(async () => Response.json([candidate]));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.matchOffAppOpponentSuggestions(homeSquadId, 'Unathletico Madrid'))
      .resolves.toEqual([candidate]);
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/squads/${homeSquadId}/opponents/suggestions?name=Unathletico%20Madrid`,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('marks the current account-setup version through the private profile resource', async () => {
    const profile = await createMockApi().me();
    const fetcher = vi.fn(async () => Response.json({ ...profile, onboardingVersion: 1 }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.updateProfile({ onboardingVersion: 1 }))
      .resolves.toMatchObject({ onboardingVersion: 1 });
    expect(fetcher).toHaveBeenCalledWith(
      'https://ball.example/api/me',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ onboardingVersion: 1 }),
      }),
    );
  });

  it('uses the squad resource for owner rename and archive', async () => {
    const squadId = crypto.randomUUID();
    const renamed = {
      id: squadId,
      name: 'Monday Night Football',
      handle: 'monday-5v5s',
      crest: null,
      memberCount: 8,
      isArchived: false,
      isOwner: true,
      viewerRole: 'owner' as const,
      timezone: 'America/Detroit',
      visibility: 'public' as const,
    };
    const archived = { ...renamed, isArchived: true };
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json(renamed))
      .mockResolvedValueOnce(Response.json(archived));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.renameSquad(squadId, { name: renamed.name })).resolves.toEqual(renamed);
    await expect(api.archiveSquad(squadId)).resolves.toEqual(archived);

    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      `https://ball.example/api/squads/${squadId}`,
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ name: renamed.name }) }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `https://ball.example/api/squads/${squadId}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('puts a squad visibility change on its manager-capable route', async () => {
    const squad = {
      id: crypto.randomUUID(),
      name: 'Monday Night Football',
      handle: 'monday-5v5s',
      crest: null,
      memberCount: 8,
      isArchived: false,
      isOwner: false,
      viewerRole: 'manager' as const,
      timezone: 'America/Detroit',
      visibility: 'private' as const,
    };
    const fetcher = vi.fn(async () => Response.json(squad));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.updateSquadVisibility(squad.id, { visibility: 'private' }))
      .resolves.toEqual(squad);
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/squads/${squad.id}/visibility`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ visibility: 'private' }),
      }),
    );
  });

  it('posts one peer rating to the player-scoped contract route', async () => {
    const matchId = crypto.randomUUID();
    const playerId = crypto.randomUUID();
    const submission = { matchId, playerId, stars: 4.3 };
    const fetcher = vi.fn(async () => Response.json(submission));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.ratePlayer(matchId, playerId, { stars: 4.3 })).resolves.toEqual(submission);
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${matchId}/players/${playerId}/rating`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ stars: 4.3 }),
      }),
    );
  });

  it('puts and clears the single MVP ballot on the match resource', async () => {
    const matchId = crypto.randomUUID();
    const candidatePlayerId = crypto.randomUUID();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ matchId, candidatePlayerId }))
      .mockResolvedValueOnce(Response.json({ cleared: true }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.voteForMvp(matchId, candidatePlayerId)).resolves.toEqual({
      matchId,
      candidatePlayerId,
    });
    await expect(api.clearMvpVote(matchId)).resolves.toEqual({ cleared: true });
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      `https://ball.example/api/matches/${matchId}/mvp-vote`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ candidatePlayerId }),
      }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `https://ball.example/api/matches/${matchId}/mvp-vote`,
      expect.objectContaining({ method: 'DELETE' }),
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

  it('deletes a rejected guest through the guest-scoped resource', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const playerId = crypto.randomUUID();
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.rejectGuest(match.id, playerId);

    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${match.id}/guests/${playerId}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('uses the generate and revision-guarded lineup routes', async () => {
    const match = createFixtureState().matches[0];
    if (!match) throw new Error('Missing match fixture');
    const fetcher = vi.fn(async () => Response.json(match));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.generateLineup(match.id, { expectedRevision: 0 });
    await api.saveLineup(match.id, { expectedRevision: 3, assignments: [] });

    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      `https://ball.example/api/matches/${match.id}/lineup/generate`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ expectedRevision: 0 }) }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `https://ball.example/api/matches/${match.id}/lineup`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ expectedRevision: 3, assignments: [] }),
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

  it('posts squad venues to the contract route and preserves nearby venue details', async () => {
    const squadId = '60000000-0000-4000-8000-000000000001';
    const nearby = {
      id: '70000000-0000-4000-8000-000000000001', name: 'Existing Ground', area: 'North',
      lat: 42.9, lng: -85.6, checkinRadiusM: 200,
    };
    const fetcher = vi.fn(async () => Response.json({
      error: 'venue_nearby', message: 'A nearby pitch already exists', details: { nearby: [nearby] },
    }, { status: 409 }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    const input = { name: 'New Ground', lat: 42.9, lng: -85.6, source: 'pin' as const };

    await expect(api.createSquadVenue(squadId, input)).rejects.toMatchObject({
      code: 'venue_nearby', details: { nearby: [nearby] },
    });
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/squads/${squadId}/venues`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }),
    );
  });

  it('treats a transport failure as retryable instead of claiming the resource is missing', async () => {
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher: async () => {
        throw new TypeError('Network request failed');
      },
    });

    const cause = await api.getMatch(crypto.randomUUID()).catch((error: unknown) => error);
    expect(cause).toMatchObject({ code: 'internal_error' });
    expect(isMissingFailure(cause)).toBe(false);
    expect((cause as Error).message).toContain('Try again');
  });

  it.each([
    Response.json({ error: 'unauthorized', message: 'Sign in required' }, { status: 401 }),
    new Response(null, { status: 401 }),
  ])('announces a 401 before surfacing its error, whatever the body', async (response) => {
    const onUnauthorized = vi.fn();
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher: async () => response.clone(),
      onUnauthorized,
    });

    await expect(api.me()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('announces a 401 on a native request that carried its cookie', async () => {
    const onUnauthorized = vi.fn();
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher: async () => Response.json({ error: 'unauthorized', message: 'no' }, { status: 401 }),
      getCookie: () => 'better-auth.session_token=abc',
      onUnauthorized,
    });

    await expect(api.me()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  /**
   * **The sign-out the owner kept hitting on build 13.** `getCookie` wired and returning null is
   * a native request that went out with no credential at all — most often because the keychain is
   * unreadable while the phone is locked. The server refusing an anonymous request is the correct
   * answer to the question that was actually asked, and it is not evidence that the stored session
   * has ended, so it must not drop the person back to the entry screen. The error still surfaces;
   * only the sign-out is withheld.
   */
  it('does not announce a 401 when the cookie could not be read', async () => {
    const onUnauthorized = vi.fn();
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher: async () => Response.json({ error: 'unauthorized', message: 'no' }, { status: 401 }),
      getCookie: () => null,
      onUnauthorized,
    });

    await expect(api.me()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('rejects a successful response that violates the contract', async () => {
    const fetcher = vi.fn(async () => Response.json({ id: 'not-a-match' }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.getMatch(crypto.randomUUID())).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });
});

/**
 * CV-46 — what the client throws when the server refuses without a contract error body.
 *
 * Reported from the owner's first device build: saving a profile hit `PATCH /api/me`, a route
 * that exists for `GET` only, and the app said "the match server returned an invalid error" —
 * a sentence about the client's parser rather than anything a reader can act on.
 */
describe('a refusal with no contract error body', () => {
  const refuse = (status: number) =>
    createHttpMatchApi({
      baseUrl: 'https://ball.example',
      // No JSON body at all, which is what Next returns for an unimplemented method.
      fetcher: async () => new Response(null, { status }),
    });

  it('routes a bodyless 401 to sign-in rather than to "invalid"', async () => {
    /**
     * The unreported half of the bug and the worse one. `isSignedOut` tests for
     * `unauthorized`; the old code produced `validation_failed`, so an expired session
     * arriving without a JSON body could never reach the sign-in redirect — the screens
     * would offer a retry that cannot work, which is the failure CB-21 and CV-13 fixed at
     * the screen level while this layer could still cause it.
     */
    await expect(refuse(401).me()).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('does not let version skew read as a deleted match', async () => {
    /**
     * Codex New's blocker on the first version, and the reason this is the sharpest test in
     * the file. `isMissingFailure` decides from the code and is true for every `not_found`,
     * so mapping a bodyless 404/405 there turned "this deployment does not serve that route"
     * into "this match is gone" — on the shared-link and match-detail screens, about a match
     * that exists.
     */
    for (const status of [404, 405]) {
      const cause = await refuse(status).me().catch((error: unknown) => error);
      expect(isMissingFailure(cause)).toBe(false);
    }
  });

  it('still reports a real missing resource as missing, when the server says so', async () => {
    // The contract-shaped 404 goes through the parsed branch and must be unaffected — that
    // is the path CB-32's dead-link copy depends on.
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher: async () =>
        new Response(JSON.stringify({ error: 'not_found', message: 'No such match' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
    });

    const cause = await api.me().catch((error: unknown) => error);
    expect(isMissingFailure(cause)).toBe(true);
  });

  it('renders copy a person can act on, not just a code', async () => {
    // The branch claims the new copy names version skew and retryability. Asserting only
    // codes left all four messages free to change without failing anything.
    const message = async (status: number) =>
      (await refuse(status).me().catch((error: unknown) => error) as Error).message;

    expect(await message(401)).toContain('Sign in again');
    expect(await message(405)).toContain('version of the app');
    expect(await message(503)).toContain('Try again');
  });

  it('never answers validation_failed, which means the caller sent something bad', async () => {
    // The whole point: none of these are the caller's fault, and the old code said they were.
    for (const status of [401, 403, 404, 405, 500, 418]) {
      await expect(refuse(status).me()).rejects.not.toMatchObject({ code: 'validation_failed' });
    }
  });

  it('says a server fault is a server fault and worth retrying', async () => {
    await expect(refuse(503).me()).rejects.toMatchObject({ code: 'internal_error' });
  });
});

describe('moderation requests', () => {
  it('uses session-bound report and block routes with the intended verbs', async () => {
    const reporterId = crypto.randomUUID();
    const targetId = crypto.randomUUID();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (init?.method === 'DELETE') return Response.json({ ok: true });
      if (url.endsWith('/api/moderation/reports')) {
        return Response.json({
          id: crypto.randomUUID(),
          reporterId,
          targetType: 'user',
          targetId,
          targetLabel: 'Reported player',
          category: 'harassment',
          details: null,
          status: 'open',
          reviewedBy: null,
          reviewedAt: null,
          resolutionNote: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      return Response.json({
        blockedUserId: targetId,
        displayName: 'Reported player',
        createdAt: new Date().toISOString(),
      });
    });
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.createModerationReport({
      targetType: 'user', targetId, category: 'harassment', details: null,
    });
    await expect(api.blockUser(targetId)).resolves.toMatchObject({
      blockedUserId: targetId,
      displayName: 'Reported player',
    });
    await api.unblockUser(targetId);

    expect(calls.map(({ url, init }) => [url, init?.method])).toEqual([
      ['https://ball.example/api/moderation/reports', 'POST'],
      [`https://ball.example/api/blocks/${targetId}`, 'PUT'],
      [`https://ball.example/api/blocks/${targetId}`, 'DELETE'],
    ]);
    expect(JSON.parse(String(calls[0]?.init?.body))).not.toHaveProperty('reporterId');
  });
});

/**
 * CV-181. The header is the half of the item no test can prove is *correct* — only the binary
 * knows its own build number, and the check for that is the owner's first TestFlight install
 * showing `X-Client-Build: 19` in the Vercel logs. What is provable here is that whatever the
 * caller supplies reaches every request, including the ones that carry nothing else.
 */
describe('the client build header', () => {
  const match = () => {
    const fixture = createFixtureState().matches[0];
    if (!fixture) throw new Error('Missing match fixture');
    return fixture;
  };

  it('rides on an ordinary unauthenticated request', async () => {
    const target = match();
    const fetcher = vi.fn(async () => Response.json(target));
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher,
      clientBuildHeaders: { 'X-Client-Build': '19' },
    });

    await api.getMatch(target.id);

    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${target.id}`,
      expect.objectContaining({ headers: { 'X-Client-Build': '19' } }),
    );
  });

  it('rides alongside the cookie and the content type rather than replacing either', async () => {
    const target = match();
    const fetcher = vi.fn(async () => Response.json(target));
    const api = createHttpMatchApi({
      baseUrl: 'https://ball.example',
      fetcher,
      getCookie: () => 'better-auth.session_token=token',
      clientBuildHeaders: { 'X-Client-Build': '19' },
    });

    await api.setRsvp(target.id, { rsvp: 'in' });

    expect(fetcher).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Build': '19',
          Cookie: 'better-auth.session_token=token',
        },
      }),
    );
  });

  /** Web has no binary to name, and a header claiming a build it does not have would be a lie. */
  it('sends nothing when the build is unknown', async () => {
    const target = match();
    const fetcher = vi.fn(async (_input: string, _init?: RequestInit) => Response.json(target));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await api.getMatch(target.id);

    const init = fetcher.mock.calls[0]?.[1];
    expect(init?.headers ?? {}).not.toHaveProperty('X-Client-Build');
  });
});

describe('squad reminder transport', () => {
  it('posts only the selected side and parses the cooldown', async () => {
    const matchId = '20000000-0000-4000-8000-000000000002';
    const squadId = '30000000-0000-4000-8000-000000000003';
    const fetcher = vi.fn(async () => Response.json({ nextAvailableAt: '2026-10-12T18:00:00.000Z' }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.remindSquad(matchId, { squadId })).resolves.toEqual({
      nextAvailableAt: '2026-10-12T18:00:00.000Z',
    });
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${matchId}/remind-squad`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ squadId }) }),
    );
  });
});

describe('targeted player ping transport', () => {
  it('posts the selected squad and member and parses the cooldown', async () => {
    const matchId = '20000000-0000-4000-8000-000000000002';
    const squadId = '30000000-0000-4000-8000-000000000003';
    const userId = '40000000-0000-4000-8000-000000000004';
    const fetcher = vi.fn(async () => Response.json({ nextAvailableAt: '2026-10-12T18:00:00.000Z' }));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });

    await expect(api.pingSquadMember(matchId, { squadId, userId })).resolves.toEqual({
      nextAvailableAt: '2026-10-12T18:00:00.000Z',
    });
    expect(fetcher).toHaveBeenCalledWith(
      `https://ball.example/api/matches/${matchId}/ping-player`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ squadId, userId }) }),
    );
  });
});

describe('Full time undo transport', () => {
  it('posts to the undo endpoint and parses the returned match', async () => {
    const mock = createMockApi(createFixtureState());
    const [match] = await mock.listMatches(); const detail = await mock.getMatch(match!.id);
    const fetcher = vi.fn(async () => Response.json(detail));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await expect(api.undoFullTime(detail.id)).resolves.toMatchObject({ id: detail.id });
    expect(fetcher).toHaveBeenCalledWith(`https://ball.example/api/matches/${detail.id}/full-time/undo`,
      expect.objectContaining({ method: 'POST', body: '{}' }));
  });
});

describe('not played transport', () => {
  it.each([false, true])('posts the mark/undo choice (%s) and parses the returned detail', async undo => {
    const mock = createMockApi(createFixtureState());
    const [summary] = await mock.listMatches();
    const detail = await mock.getMatch(summary!.id);
    const fetcher = vi.fn(async () => Response.json(detail));
    const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
    await expect(api.setMatchNotPlayed(detail.id, undo)).resolves.toMatchObject({ id: detail.id });
    expect(fetcher).toHaveBeenCalledWith(`https://ball.example/api/matches/${detail.id}/not-played`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ undo }) }));
  });
});

describe('cancelled history removal transport', () => {
  it('posts to the dedicated removal route and parses the retained record', async () => {
    const mock = createMockApi(createFixtureState());
    const first = (await mock.listMatches())[0];
    if (!first) throw new Error('Missing fixture');
    const detail = await mock.getMatch(first.id);
    const fetcher = vi.fn(async () => Response.json({...detail,hiddenFromHistoryAt:new Date().toISOString()}));
    const api = createHttpMatchApi({baseUrl:'https://ball.example',fetcher});
    await expect(api.removeFromHistory(detail.id)).resolves.toMatchObject({id:detail.id,hiddenFromHistoryAt:expect.any(String)});
    expect(fetcher).toHaveBeenCalledWith(`https://ball.example/api/matches/${detail.id}/remove-from-history`,
      expect.objectContaining({method:'POST',body:'{}'}));
  });
});


it('lists squad pitches and soft-removes through the scoped venue route', async () => {
  const squadId = crypto.randomUUID(), venueId = crypto.randomUUID();
  const pitch = { id: venueId, name: 'Training Field', area: 'North', lat: 42, lng: -85, checkinRadiusM: 200,
    squadId, addedByDisplayName: 'Mante', canRemove: true };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json([pitch])).mockResolvedValueOnce(Response.json([]));
  const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
  await expect(api.listSquadVenues(squadId)).resolves.toEqual([pitch]);
  await expect(api.removeSquadVenue(squadId, venueId)).resolves.toEqual([]);
  expect(fetcher).toHaveBeenNthCalledWith(1, `https://ball.example/api/squads/${squadId}/venues`, expect.anything());
  expect(fetcher).toHaveBeenNthCalledWith(2, `https://ball.example/api/squads/${squadId}/venues/${venueId}`, expect.objectContaining({ method: 'DELETE' }));
});


it('sends explicit vouch arrivals and correction timestamps through POST and PATCH', async () => {
  const seed = createFixtureState(), detail = await createMockApi(seed).getMatch(seed.matches[0]!.id);
  const fetcher = vi.fn(async () => Response.json(detail));
  const api = createHttpMatchApi({ baseUrl: 'https://ball.example', fetcher });
  const input = { arrivedAt: '2026-10-20T20:30:00Z' };
  await api.vouchForPlayer(detail.id, 'player', input);
  await api.correctVouchedArrival(detail.id, 'player', input);
  expect(fetcher).toHaveBeenNthCalledWith(1, expect.stringContaining('/players/player/vouch'), expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }));
  expect(fetcher).toHaveBeenNthCalledWith(2, expect.stringContaining('/players/player/vouch'), expect.objectContaining({ method: 'PATCH', body: JSON.stringify(input) }));
});
