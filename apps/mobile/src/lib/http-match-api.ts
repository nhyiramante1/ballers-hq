import { trackAppMutation } from './app-update-safety';
import type { UpdateMatchVenueInput } from '@campus-ball/shared/contract';
import { observeRequiredUpdate } from './required-update-signal';
import {
  feedbackReceiptSchema,
  apiErrorSchema,
  squadVenueApiErrorSchema,
  matchDetailSchema,
  matchSummarySchema,
  moderationReportV19Schema,
  myProfileSchema,
  referralSummarySchema,
  playerSummarySchema,
  pitchClashSchema,
  publicMatchSchema,
  pushTokenRegistrationSchema,
  ratingSubmissionSchema,
  mvpVoteClearSchema,
  mvpVoteSubmissionSchema,
  squadReminderResultSchema,
  deleteAccountOutcomeSchema,
  deleteAccountInputSchema,
  leaveSquadOutcomeSchema,
  routes,
  squadSchema,
  squadInvitationSchema,
  squadMemberSchema,
  squadPendingInvitationSchema,
  squadSearchResultSchema,
  squadOpponentSuggestionSchema,
  offAppOpponentMatchSchema,
  userBlockSchema,
  venueSchema,
  squadVenueSchema,
  competitionSchema,
  competitionDetailSchema,
  type CheckInInput,
  type OnMyWayInput,
  type AddPlayerInput,
  type ClaimRoleInput,
  type CreateMatchInput,
  type PitchClashInput,
  type CreateSquadMatchInput,
  type OfferOrganizerInput,
  type ConvertSquadMatchInput,
  type CreateModerationReportInput,
  type CreateSquadInput,
  type CreateSquadVenueInput,
  type DeleteAccountInput,
  type GuestTapInInput,
  type GenerateLineupInput,
  type RegisterPushTokenInput,
  type RatePlayerInput,
  type RenameSquadInput,
  type RsvpInput,
  type RemindSquadInput,
  type PingSquadMemberInput,
  type SaveLineupInput,
  type TransferHostInput,
  type UpdateProfileInput,
  type UpdateMatchDetailsInput,
  type UpdateSquadVisibilityInput,
  type SubmitFeedbackInput,
  type CreateCompetitionInput,
  type RespondCompetitionEntryInput,
  type ScheduleCompetitionRoundInput,
  type CompetitionTiebreakInput,
} from '@campus-ball/shared/contract';
import { ApiClientError, type MatchApi } from '@campus-ball/shared/mock';
import type { ZodType } from 'zod';
import { z } from 'zod';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export type HttpMatchApiOptions = {
  baseUrl: string;
  fetcher?: Fetcher;
  getCookie?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void;
  /**
   * CV-181. Sent on every request as `X-Client-Build` so the server can see which binary is
   * talking to it. Passed in rather than read here so this module stays free of native imports
   * and a test can state the build outright.
   */
  clientBuildHeaders?: Record<string, string>;
};

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}

/** Routes that answer only "it worked". Declared once rather than inline at each caller. */
const okSchema = z.object({ ok: z.boolean() });

export function createHttpMatchApi({
  baseUrl,
  fetcher = fetch,
  getCookie,
  onUnauthorized,
  clientBuildHeaders = {},
}: HttpMatchApiOptions): MatchApi {
  const readCache = new Map<string, { etag: string; data: unknown }>();
  let cacheIdentity: string | undefined;
  let cacheEpoch = 0;
  function clearReadCache() {
    readCache.clear();
    cacheEpoch++;
  }
  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  /**
   * What to throw when the server refuses without a parseable contract error — CV-46.
   *
   * **The previous answer was `validation_failed` for every such response, and it was wrong
   * in two ways that both cost real time.**
   *
   * `validation_failed` means *your input was bad*. A route that does not exist, a method the
   * server does not implement, or a crash are none of those — they blame the caller for a
   * fault that is ours. This board already corrected exactly this shape once, in
   * `use-match`'s `mutate`: *"a code that blames the caller's input for what may have been a
   * network drop or a bug of ours."* The same mistake was still sitting one layer below it.
   *
   * **The unreported half is worse.** A `401` whose body is not contract-shaped became
   * `validation_failed`, and `isSignedOut` tests for `unauthorized` — so an expired session
   * arriving without a JSON body would never route to sign-in. The screens would show
   * "invalid" and offer a retry that could not work, which is the exact failure CB-21 and
   * CV-13 fixed at the screen level while this layer could still produce it.
   *
   * **Reported from the owner's first device build**, where saving a profile hit `PATCH
   * /api/me` — a route that exists for `GET` only, so a bodyless 405 — and the app said
   * *"the match server returned an invalid error"*, which describes the client's parser
   * rather than anything the reader can act on.
   */
  function bodylessFailure(status: number): ApiClientError {
    if (status === 401) {
      return new ApiClientError('unauthorized', 'Your session has expired. Sign in again.');
    }
    if (status === 403) {
      return new ApiClientError('forbidden', 'You are not allowed to do that.');
    }
    /**
     * **Version skew, and deliberately NOT `not_found`.** Codex New's review caught this: the
     * first version mapped these to `not_found` on the reasoning that the resource is not
     * there — but `isMissingFailure` decides from the *code* and is true for every
     * `not_found`. So a bodyless refusal became the missing-resource state, and a shared link
     * to a perfectly good match would have said the match was gone.
     *
     * **A bodyless refusal is never the server's considered answer.** Every real `not_found`
     * this API produces carries a contract body and is parsed above; a 404 or 405 with no
     * body came from the framework, meaning the route was not matched at all. That is the app
     * asking for something this deployment does not serve — neither the reader's fault nor
     * fixable by retrying, and emphatically not a statement about the resource.
     *
     * So 404 is grouped with 405 rather than kept as `not_found`: both are the same event
     * wearing different status codes, and the review's "if desired" is answered by the fact
     * that the resource-shaped 404 never reaches here.
     */
    if (status === 404 || status === 405) {
      return new ApiClientError(
        'internal_error',
        'This is not available yet in this version of the app.',
      );
    }
    if (status >= 500) {
      return new ApiClientError('internal_error', 'The match server had a problem. Try again shortly.');
    }
    // Deliberately still generic, and deliberately no longer `validation_failed`: an
    // unrecognised refusal is unexplained, not the caller's fault.
    return new ApiClientError('internal_error', `The match server refused that (${status}).`);
  }

  async function requestCore<T>(path: string, schema: ZodType<T>, init?: RequestInit, unconditional = false): Promise<T> {
    let response: Response;
    const cacheable = (!init?.method || init.method === 'GET') && !path.includes('ratingScreen=1') && /^\/api\/matches(?:\/(?:by-slug\/)?[^/?]+)?(?:\?.*)?$/.test(path);
    let cached: { etag: string; data: unknown } | undefined;
    let epoch = cacheEpoch;
    // Hoisted out of the try because the 401 rule below needs to know whether this request
    // actually carried a credential.
    let cookie: string | null = null;
    try {
      cookie = (await getCookie?.()) || null;
      const identity = JSON.stringify([cookie, Object.entries(clientBuildHeaders).sort()]);
      if (identity !== cacheIdentity) { clearReadCache(); cacheIdentity = identity; }
      epoch = cacheEpoch;
      cached = cacheable && !unconditional ? readCache.get(path) : undefined;
      response = await fetcher(endpoint(baseUrl, path), {
        ...init,
        ...(cacheable ? { cache: 'no-store' as const } : {}),
        // Native requests carry the SecureStore cookie explicitly. Browsers keep using
        // their HttpOnly cookie jar, where credentials: include is the correct path.
        credentials: cookie ? 'omit' : 'include',
        headers: {
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          // CV-181. Every request, authenticated or not — half the traffic identifying itself
          // would leave the logs unable to answer "is anybody still on the old build?".
          ...clientBuildHeaders,
          ...(cookie ? { Cookie: cookie } : {}),
          ...(cached ? { 'If-None-Match': cached.etag } : {}),
          ...init?.headers,
        },
      });
    } catch {
      // A transport failure says nothing about whether the requested resource exists.
      // `not_found` drives permanent missing-resource UI, so using it here made an
      // offline phone claim that a valid shared match had been deleted.
      throw new ApiClientError('internal_error', 'Could not reach the match server. Try again.');
    }

    if (clientBuildHeaders['X-App-Bundle-Sequence']) observeRequiredUpdate(response);
    if (response.status === 304) {
      if (cached && epoch === cacheEpoch) return clone(cached.data) as T;
      if (!unconditional) return requestCore(path, schema, init, true);
      throw new ApiClientError('internal_error', 'The match server returned no data. Try again.');
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) clearReadCache();
      else if (cacheable) readCache.delete(path);
      /**
       * **A 401 only means the session ended if we presented one — owner-reported 2026-08-26,
       * "I still keep getting signed out".**
       *
       * `onUnauthorized` clears the experience mode, which drops the person back to the entry
       * screen. Firing it on *every* 401 makes that conclusion from a request that may never have
       * been authenticated in the first place: when `getCookie` is wired (native), a null return
       * means the stored cookie could not be read — the keychain is unreadable while the phone is
       * locked, which `auth-session-provider` now addresses on the write side — and the request
       * then goes out bare. The server is right to refuse it, and refusing an anonymous request
       * says nothing whatsoever about whether the stored session is still valid. Signing somebody
       * out on that basis is inferring the wrong thing from a correct answer.
       *
       * `getCookie === undefined` is the browser, where the cookie jar attaches credentials
       * without being asked, so a 401 there really does mean the session is gone. That is why the
       * provider wires `getCookie` on native only: its presence is what makes "no cookie" mean
       * "we sent nothing" rather than "the browser handled it".
       */
      const presentedCredential = getCookie === undefined || cookie !== null;
      if (response.status === 401 && presentedCredential) onUnauthorized?.();
      const parsed = apiErrorSchema.safeParse(body);
      if (parsed.success) {
        throw new ApiClientError(parsed.data.error, parsed.data.message, parsed.data.details);
      }
      const squadVenueError = squadVenueApiErrorSchema.safeParse(body);
      if (squadVenueError.success) {
        throw new ApiClientError(
          squadVenueError.data.error,
          squadVenueError.data.message,
          squadVenueError.data.details,
        );
      }
      throw bodylessFailure(response.status);
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      if (cacheable) readCache.delete(path);
      throw new ApiClientError('validation_failed', 'The match server returned invalid data');
    }
    if (cacheable && epoch === cacheEpoch) {
      readCache.delete(path);
      const etag = response.headers.get('ETag');
      if (etag) readCache.set(path, { etag, data: clone(parsed.data) });
      if (readCache.size > 64) readCache.delete(readCache.keys().next().value!);
    }
    return parsed.data;
  }

  async function request<T>(path: string, schema: ZodType<T>, init?: RequestInit): Promise<T> {
    const mutation = init?.method !== undefined && !['GET', 'HEAD'].includes(init.method);
    if (mutation) clearReadCache();
    const finish = trackAppMutation(init?.method);
    try { return await requestCore(path, schema, init); }
    finally { if (mutation) clearReadCache(); finish(); }
  }

  function post<TInput, TOutput>(path: string, input: TInput, schema: ZodType<TOutput>) {
    return request(path, schema, { method: 'POST', body: JSON.stringify(input) });
  }

  /**
   * No body, because the routes that use it address the resource the session already
   * identifies — there is nothing to send that the cookie does not already say.
   */
  function del<TOutput>(path: string, schema: ZodType<TOutput>) {
    return request(path, schema, { method: 'DELETE' });
  }


  return {
    listCompetitions: () => request(routes.competitions, competitionSchema.array()),
    getCompetition: (competitionId: string) =>
      request(routes.competition(encodeURIComponent(competitionId)), competitionDetailSchema),
    createCompetition: (input: CreateCompetitionInput) =>
      post(routes.competitions, input, competitionDetailSchema),
    respondCompetitionEntry: (competitionId: string, squadId: string,
      input: RespondCompetitionEntryInput) => post(
        routes.respondCompetitionEntry(encodeURIComponent(competitionId), encodeURIComponent(squadId)),
        input,
        competitionDetailSchema,
      ),
    scheduleCompetitionRound: (competitionId: string, input: ScheduleCompetitionRoundInput) =>
      post(routes.scheduleCompetitionRound(encodeURIComponent(competitionId)), input, competitionDetailSchema),
    setCompetitionTiebreak: (matchId: string, input: CompetitionTiebreakInput) =>
      post(routes.competitionTiebreak(encodeURIComponent(matchId)), input, competitionDetailSchema),
    listMatches: () => request(routes.matches, matchSummarySchema.array()),
    // Added alongside the mock's `listVenues` so both implementations satisfy MatchApi.
    // `GET /api/venues` is not built yet, so this 404s in HTTP mode until Codex adds it;
    // the app runs in mock mode today, so nothing reaches it in the meantime.
    listVenues: () => request(routes.venues, venueSchema.array()),
    listSquadVenues: (squadId: string) => request(routes.squadVenues(encodeURIComponent(squadId)), squadVenueSchema.array()),
    removeSquadVenue: (squadId: string, venueId: string) => del(routes.squadVenue(encodeURIComponent(squadId), encodeURIComponent(venueId)), squadVenueSchema.array()),
    createSquadVenue: (squadId: string, input: CreateSquadVenueInput) =>
      post(routes.squadVenues(encodeURIComponent(squadId)), input, venueSchema),
    checkPitchClashes: (input: PitchClashInput) =>
      post(routes.pitchClashes, input, pitchClashSchema.array()),
    getMatch: (matchId, sideSquadId, options) => {
      const query = new URLSearchParams();
      if (sideSquadId !== undefined) query.set('sideSquadId', sideSquadId);
      if (options?.ratingScreen) query.set('ratingScreen', '1');
      return request(routes.match(encodeURIComponent(matchId)) + (query.size ? `?${query}` : ''), matchDetailSchema,
        options?.ratingScreen ? { cache: 'no-store' } : undefined);
    },
    // CB-32. Cross-lane, declared: forced by the new `MatchApi` method.
    getMatchBySlug: (slug, sideSquadId) =>
      request(routes.matchBySlug(encodeURIComponent(slug)) +
        (sideSquadId === undefined ? '' : `?sideSquadId=${encodeURIComponent(sideSquadId)}`), matchDetailSchema),
    getPublicMatch: (slug) => request(routes.publicMatch(encodeURIComponent(slug)), publicMatchSchema),
    createMatch: (input: CreateMatchInput) => post(input.opponentName == null ? routes.matches : routes.offAppMatches, input, matchDetailSchema),
    updateMatchDetails: (matchId, input: UpdateMatchDetailsInput) =>
      request(routes.match(encodeURIComponent(matchId)), matchDetailSchema, {
        method: 'PATCH', body: JSON.stringify(input),
      }),
    updateMatchVenue: (matchId, input: UpdateMatchVenueInput) =>
      request(`${routes.match(encodeURIComponent(matchId))}/venue`, matchDetailSchema, {
        method: 'PATCH', body: JSON.stringify(input),
      }),
    createSquadMatch: (input: CreateSquadMatchInput) =>
      post(routes.squadMatches, input, matchDetailSchema),
    searchSquadOpponents: (homeSquadId, query) =>
      request(
        routes.squadOpponents(encodeURIComponent(homeSquadId), query),
        squadSearchResultSchema.array(),
      ),
    suggestSquadOpponents: (homeSquadId) =>
      request(
        routes.squadOpponentSuggestions(encodeURIComponent(homeSquadId)),
        squadOpponentSuggestionSchema.array(),
      ),
    matchOffAppOpponentSuggestions: (homeSquadId, opponentName) =>
      request(
        routes.squadOpponentSuggestions(encodeURIComponent(homeSquadId), opponentName),
        offAppOpponentMatchSchema.array(),
      ),
    acceptSquadMatch: (matchId, input = {}) =>
      post(routes.acceptSquadMatch(encodeURIComponent(matchId)), input, matchDetailSchema),
    declineSquadMatch: (matchId, input = {}) =>
      post(routes.declineSquadMatch(encodeURIComponent(matchId)), input, matchDetailSchema),
    convertSquadMatch: (matchId, input: ConvertSquadMatchInput) =>
      post(routes.convertSquadMatch(encodeURIComponent(matchId)), input, matchDetailSchema),
    offerOrganizer: (matchId, input: OfferOrganizerInput) =>
      post(routes.offerOrganizer(encodeURIComponent(matchId)), input, matchDetailSchema),
    acceptOrganizerOffer: (matchId) =>
      post(routes.acceptOrganizerOffer(encodeURIComponent(matchId)), {}, matchDetailSchema),
    stepDownOrganizer: (matchId) =>
      post(routes.stepDownOrganizer(encodeURIComponent(matchId)), {}, matchDetailSchema),
    reportMatchResult: (matchId, input) =>
      post(routes.reportMatchResult(encodeURIComponent(matchId)), input, matchDetailSchema),
    endMatch: (matchId) =>
      post(routes.endMatch(encodeURIComponent(matchId)), {}, matchDetailSchema),
    undoFullTime: (matchId) =>
      post(routes.undoFullTime(encodeURIComponent(matchId)), {}, matchDetailSchema),
    removeFromHistory: matchId => post(routes.removeFromHistory(encodeURIComponent(matchId)), {}, matchDetailSchema),
    setMatchNotPlayed: (matchId, undo = false) =>
      post(routes.notPlayed(encodeURIComponent(matchId)), { undo }, matchDetailSchema),
    disputeMatchResult: (matchId, input) =>
      post(routes.disputeMatchResult(encodeURIComponent(matchId)), input, matchDetailSchema),
    withdrawMatchResultDispute: (matchId, input) =>
      post(routes.withdrawMatchResultDispute(encodeURIComponent(matchId)), input, matchDetailSchema),
    setRsvp: (matchId, input: RsvpInput) =>
      post(routes.rsvp(encodeURIComponent(matchId)), input, matchDetailSchema),
    remindSquad: (matchId, input: RemindSquadInput = {}) =>
      post(routes.remindSquad(encodeURIComponent(matchId)), input, squadReminderResultSchema),
    pingSquadMember: (matchId, input: PingSquadMemberInput) =>
      post(routes.pingSquadMember(encodeURIComponent(matchId)), input, squadReminderResultSchema),
    transferHost: (matchId, input: TransferHostInput) =>
      post(routes.transferHost(encodeURIComponent(matchId)), input, matchDetailSchema),
    generateLineup: (matchId, input: GenerateLineupInput) =>
      post(routes.generateLineup(encodeURIComponent(matchId)), input, matchDetailSchema),
    generateSideLineup: (matchId, input) => post(routes.generateSideLineup(encodeURIComponent(matchId)), input, matchDetailSchema),
    updateAccountLineupView: (input) => request(routes.accountLineupView, myProfileSchema,
      { method: 'PUT', body: JSON.stringify(input) }),
    updateMatchLineupView: (matchId, input) => request(routes.matchLineupView(encodeURIComponent(matchId)), matchDetailSchema,
      { method: 'PUT', body: JSON.stringify(input) }),
    saveSideLineup: (matchId, input) => request(routes.sideLineup(encodeURIComponent(matchId)), matchDetailSchema,
      { method: 'PUT', body: JSON.stringify(input) }),
    updateSideSharing: (matchId, input) => request(routes.sideSharing(encodeURIComponent(matchId)), matchDetailSchema,
      { method: 'PUT', body: JSON.stringify(input) }),
    saveLineup: (matchId, input: SaveLineupInput) =>
      request(routes.lineup(encodeURIComponent(matchId)), matchDetailSchema, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    cancelMatch: (matchId, input = {}) =>
      post(routes.cancel(encodeURIComponent(matchId)), input, matchDetailSchema),
    approveGuest: (matchId, playerId) =>
      post(
        routes.approveGuest(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        {},
        matchDetailSchema,
      ),
    rejectGuest: (matchId, playerId) =>
      request(
        routes.rejectGuest(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        matchDetailSchema,
        { method: 'DELETE' },
      ),
    // CB-30. Cross-lane: this file is Claude OG's, and adding `addPlayer` to `MatchApi`
    // forces every implementation of it to exist. Mirrors the methods around it exactly and
    // nothing else here changed.
    addPlayer: (matchId, input: AddPlayerInput) =>
      post(routes.addPlayer(encodeURIComponent(matchId)), input, matchDetailSchema),
    // CB-33, and the only method here that is not a GET or a POST. `request` takes the init,
    // so the verb is the single difference rather than a new helper.
    removePlayer: (matchId, playerId) =>
      request(
        routes.removePlayer(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        matchDetailSchema,
        { method: 'DELETE' },
      ),
    // CV-35. Cross-lane, declared: adding `vouchForPlayer` to `MatchApi` forces every
    // implementation to exist. The route already exists server-side — it is the client half
    // that was missing.
    vouchForPlayer: (matchId, playerId, input = {}) =>
      post(
        routes.vouch(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        input,
        matchDetailSchema,
      ),
    correctVouchedArrival: (matchId, playerId, input) => request(routes.vouch(encodeURIComponent(matchId), encodeURIComponent(playerId)),
      matchDetailSchema, { method: 'PATCH', body: JSON.stringify(input) }),
    undoVouchForPlayer: (matchId, playerId) =>
      request(
        routes.vouch(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        matchDetailSchema,
        { method: 'DELETE' },
      ),
    // CV-37. Cross-lane, declared: `MatchApi` gained the rating seam that unblocks the
    // screen. The server route lands in the next piece; until then HTTP mode receives 404.
    ratePlayer: (matchId, playerId, input: RatePlayerInput) =>
      post(
        routes.ratePlayer(encodeURIComponent(matchId), encodeURIComponent(playerId)),
        input,
        ratingSubmissionSchema,
      ),
    voteForMvp: (matchId, candidatePlayerId) =>
      request(
        routes.mvpVote(encodeURIComponent(matchId)),
        mvpVoteSubmissionSchema,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ candidatePlayerId }),
        },
      ),
    clearMvpVote: (matchId) =>
      request(
        routes.mvpVote(encodeURIComponent(matchId)),
        mvpVoteClearSchema,
        { method: 'DELETE' },
      ),
    claimRole: (matchId, input: ClaimRoleInput) =>
      post(routes.claimRole(encodeURIComponent(matchId)), input, matchDetailSchema),
    releaseRole: (matchId, input: ClaimRoleInput) =>
      post(routes.releaseRole(encodeURIComponent(matchId)), input, matchDetailSchema),
    checkIn: (matchId, input: CheckInInput) =>
      post(routes.checkIn(encodeURIComponent(matchId)), input, matchDetailSchema),
    // #273. Returns the whole match detail, like checkIn, so the screen renders the server's
    // own projection of "On my way - 10 min" rather than a locally guessed one.
    sayOnMyWay: (matchId, input: OnMyWayInput) =>
      post(routes.onMyWay(encodeURIComponent(matchId)), input, matchDetailSchema),
    tapInAsGuest: (slug, input: GuestTapInInput) =>
      post(routes.guestTapIn(encodeURIComponent(slug)), input, publicMatchSchema),
    me: () => request(routes.me, myProfileSchema),
    referral: () => request(routes.referral, referralSummarySchema),
    applyReferral: (input) => request(routes.referral, referralSummarySchema, { method: 'POST', body: JSON.stringify(input) }),
    // CB-31. Cross-lane, declared: this file is Claude OG's, and adding `updateProfile` to
    // `MatchApi` forces every implementation to exist. `PATCH` on the same path `me` reads,
    // because it is the same resource and the body is deliberately partial — the screen
    // sends what changed. The server half is not built yet, so this 404s in HTTP mode until
    // it lands, the state `addPlayer` and the squad methods both shipped in.
    updateProfile: (input: UpdateProfileInput) =>
      request(routes.me, myProfileSchema, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    createModerationReport: (input: CreateModerationReportInput) =>
      post(routes.moderationReports, input, moderationReportV19Schema),
    submitFeedback: (input: SubmitFeedbackInput) =>
      post(routes.feedback, input, feedbackReceiptSchema),
    listUserBlocks: () => request(routes.userBlocks, userBlockSchema.array()),
    blockUser: (userId: string) =>
      request(routes.userBlock(encodeURIComponent(userId)), userBlockSchema, { method: 'PUT' }),
    unblockUser: async (userId: string) => {
      await del(routes.userBlock(encodeURIComponent(userId)), okSchema);
    },
    /** CV-79: no argument lists everybody — the invite picker. A squad id lists its members. */
    /** CV-82. `playerId` is a user id, which `PlayerSummary.id` already is. */
    getPlayer: (playerId: string) =>
      request(routes.player(encodeURIComponent(playerId)), playerSummarySchema),
    listPlayers: (squadId?: string) =>
      request(routes.players(squadId), playerSummarySchema.array()),
    searchPlayers: (query: string) =>
      request(routes.searchPlayers(query), playerSummarySchema.array()),
    registerPushToken: (input: RegisterPushTokenInput) =>
      post(routes.registerPushToken, input, pushTokenRegistrationSchema),

    // CB-28. Cross-lane: this file is Claude OG's, and adding the squad methods to `MatchApi`
    // forces every implementation to exist. The routes are not built yet, so these 404 in
    // HTTP mode until the server half lands — the same state `listVenues` shipped in.
    /**
     * CV-57. `DELETE` on the resource the session already identifies, so there is no id to
     * pass and no way to address anybody else's account.
     */
    deleteAccount: (input?: DeleteAccountInput) => request(routes.me, deleteAccountOutcomeSchema, {
      method: 'DELETE',
      ...(input === undefined ? {} : {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(deleteAccountInputSchema.parse(input)),
      }),
    }),
    listMySquads: () => request(routes.squads, squadSchema.array()),
    searchSquads: (query: string) =>
      request(routes.searchSquads(query), squadSearchResultSchema.array()),
    popularSquads: () => request(routes.popularSquads, squadSearchResultSchema.array()),
    createSquad: (input: CreateSquadInput) => post(routes.squads, input, squadSchema),
    renameSquad: (squadId: string, input: RenameSquadInput) =>
      request(routes.squad(encodeURIComponent(squadId)), squadSchema, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    updateSquadVisibility: (squadId: string, input: UpdateSquadVisibilityInput) =>
      request(routes.squadVisibility(encodeURIComponent(squadId)), squadSchema, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    archiveSquad: (squadId: string) =>
      del(routes.squad(encodeURIComponent(squadId)), squadSchema),
    /**
     * CV-77. `inviteeId` is a **user** id, which `PlayerSummary.id` already is —
     * `toPlayerSummary` maps `users.id` into it — so a caller picking somebody from
     * `listPlayers` has the right value without a second lookup.
     */
    inviteToSquad: async (squadId: string, inviteeId: string) => {
      await post(routes.inviteToSquad(encodeURIComponent(squadId)), { inviteeId }, okSchema);
    },
    listSquadPendingInvitations: (squadId: string) =>
      request(
        routes.inviteToSquad(encodeURIComponent(squadId)),
        squadPendingInvitationSchema.array(),
      ),
    listSquadMembers: (squadId: string) =>
      request(routes.squadMembers(encodeURIComponent(squadId)), squadMemberSchema.array()),
    updateSquadMemberRole: (squadId: string, userId: string, role: "manager" | "member") =>
      request(
        routes.squadMember(encodeURIComponent(squadId), encodeURIComponent(userId)),
        squadMemberSchema.array(),
        { method: 'PATCH', body: JSON.stringify({ role }) },
      ),
    removeSquadMember: (squadId: string, userId: string) =>
      del(
        routes.squadMember(encodeURIComponent(squadId), encodeURIComponent(userId)),
        squadMemberSchema.array(),
      ),
    listMyInvitations: () => request(routes.myInvitations, squadInvitationSchema.array()),
    /**
     * The route answers `{ ok: true }` and the method returns nothing: the caller's next move is
     * to reload its lists, not to read an acknowledgement. Parsed with the same `okSchema` the
     * other write-only routes use rather than importing zod for one line here.
     */
    respondToInvitation: async (invitationId: string, accept: boolean) => {
      await post(routes.respondToInvitation(encodeURIComponent(invitationId)), { accept }, okSchema);
    },
    joinSquad: (squadId: string) =>
      post(routes.joinSquad(encodeURIComponent(squadId)), {}, squadSchema),
    leaveSquad: (squadId: string) =>
      post(routes.leaveSquad(encodeURIComponent(squadId)), {}, leaveSquadOutcomeSchema),
  };
}
