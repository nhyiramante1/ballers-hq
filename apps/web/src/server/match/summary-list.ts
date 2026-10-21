import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { matchReadFacts } from './read-facts';
import { projectRatingMembers } from '../rating/participants';
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { accounts, attendanceReports, events, lineupPreferences, matchMvpVotes, matchPlayers, matchRoles, matches, profiles, ratings, squadMembers, squads, userBlocks, users, venues, type Db } from '@campus-ball/db';
import type { MatchSummary } from '@campus-ball/shared';
import { canRemoveFromHistory, historyRemovalAvailableAt } from '@campus-ball/shared/history-visibility';
import { comingLater, lineupEligible } from '@campus-ball/shared/arrivals';
import { squadCrest, resolveSquadLineupContext, resolveSquadLineupView } from '@campus-ball/shared/squad';
import { canChallengeMatchResult, canReportMatchResult } from '@campus-ball/shared/match-result-authority';
import { attended, newPlayersToRate, engineScoreToRatingStars, showAsRatingCandidateToViewer } from '@campus-ball/shared/rating';
import { canVoteForMvp } from '@campus-ball/shared/mvp';
import { expectedTurnout, showRate } from '@campus-ball/shared/reliability';
import { lineupClosesAt, acceptsMatchActions } from '@campus-ball/shared/match-rules';
import { footballDisplayName } from '@campus-ball/shared/player-name';
import { loadHistories } from '../player/service';
import { ratingWindowIsOpen } from '../rating/service';
import { squadMatchAuthority } from './authority';
import { controlsRosterSide } from './squad-side';
import { deriveStatus, countsAsConfirmed, guestsPendingCount, matchEndsAt } from './state';
import { matchFactsFromRow } from './repository';
import { manualFullTimeUndoUntil } from './clock-record';
import { NOT_PLAYED_UNDO_MS } from './not-played-state';
import { RESULT_WINDOW_MS, isOffAppResultMatch } from './result';
import { projectMatchResult } from './result-projection';
import { loadResultCardData } from './result-card';
import { loadVenueHistories } from './venue-history';
import { ApiError } from '../errors';
import { REMIND_COOLDOWN_MS } from './reach';
function grouped<T>(rows: T[], key: (row: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (id !== null) {
      const group = groups.get(id) ?? [];
      group.push(row);
      groups.set(id, group);
    }
  }
  return groups;
}

/** Fixed-query read of ids already authorized by the list visibility query.
 * No detail builders, player cards, recap, ranking or lineup history. */
export async function loadMatchSummaries(db: Db, ids: string[], userId: string, options: {
  stampedId: string | null;
  supportsTwoSidedResultDisputes: boolean;
  now?: Date;
}): Promise<MatchSummary[]> {
  if (!ids.length) return [];
  const now = options.now ?? new Date(),
    away = alias(squads, 'summary_away_squad');
  const [bases, rosterRows, roleRows, memberships, accountRows, viewerRatingsAll, receivedCounts, votes, vouches, eventRows, preferences, viewerProfiles, blocks, venueHistories] = await Promise.all([db.select({
    match: matches,
    venue: venues,
    squad: squads,
    away
  }).from(matches).innerJoin(venues, eq(venues.id, matches.venueId)).innerJoin(squads, eq(squads.id, matches.squadId)).leftJoin(away, eq(away.id, matches.awaySquadId)).where(inArray(matches.id, ids)), db.select({
    player: matchPlayers,
    profile: {
      userId: profiles.userId,
      suspendedAt: profiles.suspendedAt,
      allowCrossSquadRatings: profiles.allowCrossSquadRatings
    }
  }).from(matchPlayers).leftJoin(profiles, eq(profiles.userId, matchPlayers.userId)).where(inArray(matchPlayers.matchId, ids)).orderBy(asc(matchPlayers.rsvpAt)), db.select({
    matchId: matchRoles.matchId,
    kind: matchRoles.kind,
    isRequired: matchRoles.isRequired,
    claimedBy: matchRoles.claimedBy
  }).from(matchRoles).where(inArray(matchRoles.matchId, ids)), db.select({
    squadId: squadMembers.squadId,
    role: squadMembers.role,
    archivedAt: squads.archivedAt,
    suspendedAt: squads.suspendedAt
  }).from(squadMembers).innerJoin(squads, eq(squads.id, squadMembers.squadId)).where(eq(squadMembers.userId, userId)), db.selectDistinct({
    userId: accounts.userId,
    suspendedAt: profiles.suspendedAt
  }).from(accounts).leftJoin(profiles, eq(profiles.userId, accounts.userId)).where(or(eq(accounts.userId, userId), inArray(accounts.userId, db.select({
    userId: matchPlayers.userId
  }).from(matchPlayers).where(inArray(matchPlayers.matchId, ids))), inArray(accounts.userId, db.select({
    userId: matches.organizerOfferUserId
  }).from(matches).where(inArray(matches.id, ids))))), db.select({
    matchId: ratings.matchId,
    rateeId: ratings.rateeId,
    overall: ratings.overall,
    createdAt: ratings.createdAt
  }).from(ratings).where(and(inArray(ratings.matchId, ids), eq(ratings.raterId, userId), ne(ratings.raterId, ratings.rateeId))), db.select({
    matchId: ratings.matchId,
    count: sql<number>`count(distinct ${ratings.raterId})::int`
  }).from(ratings).where(and(inArray(ratings.matchId, ids), eq(ratings.rateeId, userId), ne(ratings.raterId, ratings.rateeId))).groupBy(ratings.matchId), db.select({
    matchId: matchMvpVotes.matchId,
    candidatePlayerId: matchMvpVotes.candidateMatchPlayerId
  }).from(matchMvpVotes).innerJoin(matchPlayers, eq(matchPlayers.id, matchMvpVotes.candidateMatchPlayerId)).where(and(inArray(matchMvpVotes.matchId, ids), eq(matchMvpVotes.voterId, userId), or(isNull(matchPlayers.userId), ne(matchPlayers.userId, userId)))), db.select({
    matchId: attendanceReports.matchId,
    subjectId: attendanceReports.subjectId,
    createdAt: attendanceReports.createdAt
  }).from(attendanceReports).where(and(inArray(attendanceReports.matchId, ids), eq(attendanceReports.kind, 'vouch'))).orderBy(asc(attendanceReports.createdAt)), db.select({
    event: events,
    actor: {
      name: users.name,
      displayName: profiles.displayName,
      nickname: profiles.nickname,
      suspendedAt: profiles.suspendedAt
    }
  }).from(events).leftJoin(users, eq(users.id, events.userId)).leftJoin(profiles, eq(profiles.userId, events.userId)).where(and(inArray(events.matchId, ids), inArray(events.kind, ['match.ended', 'match.full_time_undone', 'match.not_played', 'notification.squad_reminder.sent', 'rating.submitted']), or(ne(events.kind, 'rating.submitted'), eq(events.userId, userId)))).orderBy(desc(events.createdAt), desc(events.id)), db.select().from(lineupPreferences).where(and(eq(lineupPreferences.userId, userId), inArray(lineupPreferences.matchId, ids))), db.select({
    lineupViewMode: profiles.lineupViewMode,
    lineupViewRevision: profiles.lineupViewRevision,
    suspendedAt: profiles.suspendedAt
  }).from(profiles).where(eq(profiles.userId, userId)), db.select({
    blockerId: userBlocks.blockerId,
    blockedUserId: userBlocks.blockedUserId
  }).from(userBlocks).where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedUserId, userId))), loadVenueHistories(db, ids)]);
  const activeMemberships = memberships.filter(row => row.archivedAt === null && row.suspendedAt === null);
  const activeAccountIds = new Set(accountRows.map(row => row.userId));
  const availableAccounts = new Set(accountRows.filter(row => row.suspendedAt === null).map(row => row.userId));
  const blockedCandidateIds = new Set(blocks.map(row => row.blockerId === userId ? row.blockedUserId : row.blockerId));
  const outgoingBlockedCandidateIds = new Set(blocks.filter(row => row.blockerId === userId).map(row => row.blockedUserId));
  const byId = new Map(bases.map(base => [base.match.id, base]));
  const rosters = grouped(rosterRows, row => row.player.matchId),
    roleGroups = grouped(roleRows, row => row.matchId);
  const ratingGroups = grouped(viewerRatingsAll, row => row.matchId),
    voteByMatch = new Map(votes.map(row => [row.matchId, row]));
  const vouchGroups = grouped(vouches, row => row.matchId),
    eventGroups = grouped(eventRows, row => row.event.matchId);
  const preferenceGroups = grouped(preferences, row => row.matchId),
    receivedByMatch = new Map(receivedCounts.map(row => [row.matchId, row.count]));
  // Expected turnout is the only historical input a summary needs; share one read across users/matches.
  const historyIds = [...new Set(rosterRows.flatMap(row => countsAsConfirmed(row.player) && row.player.userId ? [row.player.userId] : []))];
  const histories = await loadHistories(db, historyIds, now);
  const summaries: MatchSummary[] = [];
  for (const matchId of ids) {
    const joined = byId.get(matchId);
    if (!joined) throw new ApiError('not_found', 'Match not found');
    const base = joined,
      match = base.match,
      awaySquad = base.away ?? undefined;
    if (base.squad.suspendedAt !== null) throw new ApiError('not_found', 'Match not found');
    const authority = squadMatchAuthority(match, userId, activeMemberships, now);
    // Same refusal as detail. Draft selection alone is not sufficient for neutral fixtures.
    if (match.status === 'draft' && !(match.organizerUserId !== null && (authority.isOrganizer || authority.controlsHome || authority.controlsAway)) && match.hostId !== userId && match.organizerOfferUserId !== userId) throw new ApiError('not_found', 'Match not found');
    const rawRows = rosters.get(matchId) ?? [],
      roles = roleGroups.get(matchId) ?? [];
    const playerRows = rawRows.filter(row => row.player.source !== 'web_guest' || row.player.isVerified || controlsRosterSide(match, authority, match.awaySquadId === null ? null : row.player.squadId ?? match.squadId)).map(row => ({
      ...row,
      matchPlayer: row.player
    }));
    const players = playerRows.map(({
      player
    }) => ({
      ...player,
      lineupSlot: player.lineupPosition && player.lineupOrdinal ? {
        position: player.lineupPosition,
        ordinal: player.lineupOrdinal
      } : null
    }));
    const facts = matchReadFacts(match);
    const status = deriveStatus(facts, players, roles, now),
      confirmedPlayers = players.filter(countsAsConfirmed);
    const viewerPlayer = players.find(player => player.userId === userId);
    const pendingOrganizerOfferAvailable = match.organizerOfferUserId !== null && availableAccounts.has(match.organizerOfferUserId);
    const awaySquadUnavailable = match.awaySquadId !== null && (!awaySquad || awaySquad.suspendedAt !== null);
    const participantSquadIds = match.awaySquadAcceptedAt === null ? [] : activeMemberships.filter(m => m.squadId === match.squadId || m.squadId === match.awaySquadId).map(m => m.squadId);
    const memberSides = activeMemberships.filter(m => m.squadId === match.squadId || match.awaySquadAcceptedAt !== null && !match.awaySquadDeclinedAt && m.squadId === match.awaySquadId);
    const ratingMember = status === 'completed' && match.ratingsRevealAt !== null && now < match.ratingsRevealAt && availableAccounts.has(userId) && viewerProfiles[0]?.suspendedAt === null ? projectRatingMembers(match, memberSides.map(side => ({
      userId,
      squadId: side.squadId
    })), rawRows.map(row => row.player)).find(member => member.userId === userId) : undefined;
    const viewerRatingWindowOpen = ratingWindowIsOpen({
      status,
      ratingsRevealAt: match.ratingsRevealAt,
      checkedInAt: viewerPlayer?.checkedInAt ?? null,
      attendance: viewerPlayer?.attendance ?? 'unknown',
      activeSquadMember: ratingMember?.activeSquadMember === true,
      now
    });
    const viewerRatings = ratingGroups.get(matchId) ?? [],
      matchEvents = eventGroups.get(matchId) ?? [];
    const viewerSubmissionEvents = viewerRatingWindowOpen && viewerRatings.length ? matchEvents.filter(row => row.event.kind === 'rating.submitted').map(row => row.event) : [];
    const lastRatingAt = !viewerRatings.length ? null : Math.max(...(viewerSubmissionEvents.length ? viewerSubmissionEvents : viewerRatings).map(row => row.createdAt.getTime()));
    const latestVouchBySubject = new Map((vouchGroups.get(matchId) ?? []).map(row => [row.subjectId, row]));
    const playerViewById = new Map(playerRows.map(row => [row.player.id, row]));
    const projectedPlayers = players.map(player => {
      const profile = playerViewById.get(player.id)?.profile;
      const active = player.userId && activeAccountIds.has(player.userId) && profile?.suspendedAt === null ? player : {
        ...player,
        userId: null
      };
      const vouch = player.userId && (player.attendance === 'present' || player.attendance === 'late') ? latestVouchBySubject.get(player.userId) : undefined;
      return {
        ...player,
        attendanceVouchedBy: vouch ? {
          at: vouch.createdAt.toISOString()
        } : null,
        showAsRatingCandidateToViewer: showAsRatingCandidateToViewer(ratingMember ?? null, active, {
          windowOpen: viewerRatingWindowOpen,
          blocked: player.userId ? blockedCandidateIds.has(player.userId) : false,
          homeSquadId: match.squadId,
          awaySquadId: match.awaySquadId,
          rateeAllowsCrossSquadRatings: profile?.allowCrossSquadRatings ?? false
        }),
        showAsMvpCandidateToViewer: canVoteForMvp(viewerPlayer, player.userId && profile?.suspendedAt ? null : player, {
          windowOpen: viewerRatingWindowOpen,
          blocked: player.userId ? outgoingBlockedCandidateIds.has(player.userId) : false,
          homeSquadId: match.squadId,
          awaySquadId: match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt ? match.awaySquadId : null
        })
      };
    });
    const ratesByUser = new Map(playerRows.flatMap(row => row.player.userId && !row.profile?.suspendedAt && histories.get(row.player.userId)?.length ? [[row.player.userId, showRate(histories.get(row.player.userId)!)] as const] : []));
    const rates = confirmedPlayers.some(p => p.userId && ratesByUser.has(p.userId)) ? confirmedPlayers.map(p => p.userId ? ratesByUser.get(p.userId) ?? 0.8 : 0.8) : [];
    const contextResolution = match.awaySquadId ? resolveSquadLineupContext({
      homeSquadId: match.squadId,
      awaySquadId: match.awaySquadId,
      rosterSquadId: rawRows.find(row => row.player.userId === userId)?.player.squadId ?? null,
      activeMemberSquadIds: activeMemberships.filter(m => m.squadId === match.squadId || match.awaySquadAcceptedAt !== null && m.squadId === match.awaySquadId).map(m => m.squadId),
      controlledSquadIds: [...(authority.controlsHome ? [match.squadId] : []), ...(authority.controlsAway ? [match.awaySquadId] : [])],
      operation: 'read'
    }) : null;
    if (contextResolution && !contextResolution.ok) throw new ApiError('forbidden', 'That squad side is not available to you');
    const context = contextResolution?.ok ? contextResolution : {
      viewerSquadId: null,
      selectionNeeded: false
    };
    const account = match.homeMinPlayers === null ? undefined : {
      mode: viewerProfiles[0]?.lineupViewMode ?? 'both',
      revision: viewerProfiles[0]?.lineupViewRevision ?? 0
    };
    const override = (preferenceGroups.get(matchId) ?? []).find(p => p.squadId === context.viewerSquadId);
    const controlled = authority.isOrganizer ? [] : [...new Set([...(authority.controlsHome ? [match.squadId] : []), ...(authority.controlsAway && match.awaySquadId ? [match.awaySquadId] : []), ...activeMemberships.filter(m => m.squadId === match.squadId || m.squadId === match.awaySquadId).map(m => m.squadId)])].filter(id => id === match.squadId ? match.organizerUserId === null || match.homeSquadAcceptedAt !== null : match.awaySquadAcceptedAt !== null);
    const remindSquadId = context.viewerSquadId ? controlled.includes(context.viewerSquadId) ? context.viewerSquadId : null : controlled[0] ?? null;
    const reminderOpen = remindSquadId !== null && acceptsMatchActions(deriveStatus(matchFactsFromRow(match), rawRows.map(r => ({
      rsvp: r.player.rsvp,
      isVerified: r.player.isVerified,
      squadId: r.player.squadId
    })), roles, now));
    const lastReminder = reminderOpen ? matchEvents.find(row => row.event.kind === 'notification.squad_reminder.sent' && (row.event.payload as {
      squadId?: string;
    } | null)?.squadId === remindSquadId)?.event : undefined;
    const nextAvailableAt = lastReminder ? new Date(lastReminder.createdAt.getTime() + REMIND_COOLDOWN_MS) : null;
    const reminderAvailability = {
      canRemind: reminderOpen && (nextAvailableAt === null || nextAvailableAt <= now),
      canPingMember: reminderOpen,
      squadId: remindSquadId,
      nextAvailableAt
    };
    const opponentStatus = match.awaySquadId === null ? null : match.awaySquadAcceptedAt !== null ? 'accepted' as const : match.awaySquadDeclinedAt !== null ? 'declined' as const : 'pending' as const;
    const homeStatus = match.organizerUserId === null ? null : match.homeSquadAcceptedAt !== null ? 'accepted' as const : match.homeSquadDeclinedAt !== null ? 'declined' as const : 'pending' as const;
    const resultSidesAccepted = match.awaySquadAcceptedAt !== null && (match.organizerUserId === null || match.homeSquadAcceptedAt !== null);
    const challengeAuthority = match.organizerUserId !== null && !options.supportsTwoSidedResultDisputes ? {
      controlsHome: false,
      controlsAway: authority.controlsAway
    } : authority;
    const controlsDisputeOwner = match.resultDisputedBySquadId === match.squadId ? challengeAuthority.controlsHome : match.resultDisputedBySquadId === match.awaySquadId ? challengeAuthority.controlsAway : false;
    const forfeitSuggestedFor: ('home' | 'away')[] = [];
    if (now >= match.kickoffAt && match.resultRevision === 0) {
      if (match.homeMinPlayers !== null && players.filter(p => p.squadId === match.squadId && p.checkedInAt !== null).length < match.homeMinPlayers) forfeitSuggestedFor.push('home');
      if (match.awayMinPlayers !== null && players.filter(p => p.squadId === match.awaySquadId && p.checkedInAt !== null).length < match.awayMinPlayers) forfeitSuggestedFor.push('away');
    }
    const canonicalResult = projectMatchResult(match, now, forfeitSuggestedFor);
    const maySeeContestedResult = authority.isOrganizer || authority.controlsHome || authority.controlsAway || participantSquadIds.includes(match.squadId) || match.awaySquadId !== null && participantSquadIds.includes(match.awaySquadId);
    const result = canonicalResult?.status === 'final' || maySeeContestedResult ? canonicalResult : null;
    const activeResultSides = base.squad.archivedAt === null && base.squad.suspendedAt === null && awaySquad !== undefined && awaySquad.archivedAt === null && awaySquad.suspendedAt === null;
    const offAppResult = isOffAppResultMatch(match),
      resultSidesReady = offAppResult ? base.squad.archivedAt === null && base.squad.suspendedAt === null : resultSidesAccepted && activeResultSides;
    const reportWindowOpen = result !== null && now < new Date(result.reportClosesAt);
    const challengeWindowOpen = result?.challengeClosesAt !== null && result?.challengeClosesAt !== undefined && now < new Date(result.challengeClosesAt);
    const homeRef = {
      id: base.squad.id,
      name: base.squad.name,
      timezone: base.squad.timezone,
      crest: squadCrest(base.squad.crest, base.squad.crestPrimary, base.squad.crestSecondary)
    };
    const awayRef = awaySquad && !awaySquadUnavailable ? {
      id: awaySquad.id,
      name: awaySquad.name,
      timezone: awaySquad.timezone,
      crest: squadCrest(awaySquad.crest, awaySquad.crestPrimary, awaySquad.crestSecondary)
    } : null;
    const clock = match.endedAt ? matchEvents.find(row => row.event.kind === 'match.ended' || row.event.kind === 'match.full_time_undone') : undefined;
    const clockEvent = clock?.event ?? null,
      endedActor = clock?.actor;
    const undoUntil = manualFullTimeUndoUntil(match, clockEvent),
      automaticEnd = (clockEvent?.payload as {
        automatic?: boolean;
      } | null)?.automatic === true;
    const notPlayed = match.cancelledAt ? matchEvents.find(row => row.event.kind === 'match.not_played' && row.event.createdAt.getTime() === match.cancelledAt!.getTime())?.event ?? null : null;
    const hiddenAt = null; // The list's visibility query already excludes hidden history.
    const removalAt = match.cancelledAt && authority.canManageMatch ? historyRemovalAvailableAt(match.cancelledAt, notPlayed?.createdAt) : null;
    const venueHistory = venueHistories.get(matchId) ?? [],
      recordedAttendance = players.some(p => p.checkedInAt !== null || p.attendance === 'present' || p.attendance === 'late');
    const offerController = memberships.find(m => m.squadId === match.squadId && (m.role === 'owner' || m.role === 'manager'));
    const checkinOpens = new Date(match.kickoffAt.getTime() - 30 * 60_000),
      checkinCloses = lineupClosesAt(match.kickoffAt, match.durationMin, match.endedAt);
    const canCheckInStatus = !['draft', 'settled', 'cancelled'].includes(status),
      viewerMvpVote = voteByMatch.get(matchId);
    const item: MatchSummary = {
      endedBy: clockEvent?.kind === "match.ended" ? {
        userId: clockEvent.userId,
        displayName: automaticEnd ? "Automatic safety close" : endedActor?.suspendedAt ? "Unavailable player" : footballDisplayName({
          displayName: endedActor?.displayName ?? endedActor?.name ?? "Match controller",
          nickname: endedActor?.nickname ?? null
        }),
        automatic: automaticEnd
      } : null,
      fullTimeUndoUntil: undoUntil?.toISOString() ?? null,
      notPlayedAt: notPlayed?.createdAt.toISOString() ?? null,
      attendanceUnrecorded: (status === "completed" || status === "settled") && !recordedAttendance,
      ratingsRevealedAt: recordedAttendance ? base.match.ratingsRevealedAt?.toISOString() ?? null : null,
      ratingsRevealAt: base.match.ratingsRevealAt?.toISOString() ?? null,
      latestVenueChange: [...venueHistory].reverse().find(change => change.to.id === base.venue.id) ?? null,
      opponentName: base.match.opponentName,
      title: base.match.title,
      result,
      id: base.match.id,
      slug: base.match.slug,
      status,
      squad: homeRef,
      awaySquad: awayRef,
      opponentResponse: opponentStatus === null ? null : {
        status: opponentStatus,
        respondedAt: (base.match.awaySquadAcceptedAt ?? base.match.awaySquadDeclinedAt)?.toISOString() ?? null
      },
      organizerId: base.match.organizerUserId,
      homeSquadResponse: homeStatus === null ? null : {
        status: homeStatus,
        respondedAt: (base.match.homeSquadAcceptedAt ?? base.match.homeSquadDeclinedAt)?.toISOString() ?? null
      },
      invitationState: opponentStatus === null ? null : {
        isOpen: opponentStatus === "pending" && base.match.cancelledAt === null && now < base.match.kickoffAt,
        closesAt: base.match.kickoffAt.toISOString(),
        confirmation: opponentStatus === "pending" && now >= base.match.kickoffAt ? "unconfirmed" : opponentStatus
      },
      squadMatchSettings: base.match.homeMinPlayers === null ? null : {
        homeMinPlayers: base.match.homeMinPlayers,
        awayMinPlayers: base.match.awayMinPlayers,
        homeConfirmed: confirmedPlayers.filter(player => player.squadId === base.match.squadId).length,
        awayConfirmed: confirmedPlayers.filter(player => player.squadId === base.match.awaySquadId).length,
        homeSharesLineup: base.match.homeSharesLineup === true,
        awaySharesLineup: base.match.awaySharesLineup === true,
        revision: base.match.squadSettingsRevision
      },
      hostId: base.match.hostId,
      venue: {
        id: base.venue.id,
        name: base.venue.name,
        area: base.venue.area,
        lat: base.venue.lat,
        lng: base.venue.lng,
        checkinRadiusM: base.venue.checkinRadiusM
      },
      kickoffAt: base.match.kickoffAt.toISOString(),
      durationMin: base.match.durationMin,
      endedAt: base.match.endedAt?.toISOString() ?? null,
      minPlayers: base.match.minPlayers,
      maxPlayers: base.match.maxPlayers,
      lockedAt: base.match.lockedAt?.toISOString() ?? null,
      teamMode: base.match.teamMode,
      notes: base.match.notes,
      counts: {
        confirmed: confirmedPlayers.length,
        comingLater: players.filter(comingLater).length,
        guestsPending: guestsPendingCount(players),
        expectedTurnout: rates.length === 0 ? null : expectedTurnout(rates),
        checkedIn: players.filter(player => player.checkedInAt !== null).length,
        // #279 fix 1. Counted over the list this detail exposes as `players` — `projectedPlayers`,
        // a one-to-one map of the roster — so a summary answers exactly what Home used to read off it.
        attended: projectedPlayers.filter(player => player.checkedInAt !== null || player.attendance === "present" || player.attendance === "late").length
      },
      viewer: {
        viewerSquadId: context.viewerSquadId,
        sideSelectionNeeded: context.selectionNeeded,
        lineupView: null,
        lineupPreferenceRevision: null,
        isHost: base.match.hostId === userId,
        canManageMatch: authority.canManageMatch,
        canCancelMatch: authority.canManageMatch && status !== "draft" && status !== "cancelled" && base.match.endedAt === null && now < base.match.kickoffAt,
        canEndMatch: authority.canManageMatch && status === "live" && base.match.endedAt === null,
        canUndoFullTime: authority.canManageMatch && undoUntil !== null && now < undoUntil && now >= base.match.endedAt!,
        canMarkNotPlayed: authority.canManageMatch && status !== "cancelled" && status !== "draft" && now >= base.match.kickoffAt,
        historyRemovalAvailableAt: removalAt?.toISOString() ?? null,
        canRemoveFromHistory: canRemoveFromHistory({
          cancelled: base.match.cancelledAt != null,
          controller: authority.canManageMatch,
          hiddenAt,
          availableAt: removalAt,
          now
        }),
        canUndoNotPlayed: authority.canManageMatch && notPlayed !== null && now.getTime() < notPlayed.createdAt.getTime() + NOT_PLAYED_UNDO_MS,
        canManageGuests: authority.canManageRoster,
        canAddPlayer: authority.canManageRoster && !["draft", "settled", "cancelled"].includes(status) && (now < base.match.kickoffAt || base.match.ratingsRevealedAt === null && now < (base.match.ratingsRevealAt ?? new Date((base.match.endedAt ?? new Date(base.match.kickoffAt.getTime() + base.match.durationMin * 60_000)).getTime() + RATING_WINDOW_MS))),
        isOrganizer: authority.isOrganizer,
        canOfferOrganizer: base.match.organizerUserId === null && base.match.awaySquadId !== null && (base.match.organizerOfferUserId === null || !pendingOrganizerOfferAvailable) && base.match.resultRevision === 0 && base.match.cancelledAt === null && activeResultSides && offerController !== undefined,
        canAcceptOrganizerOffer: base.match.organizerOfferUserId === userId && pendingOrganizerOfferAvailable && base.match.organizerUserId === null && base.match.resultRevision === 0 && base.match.cancelledAt === null && activeResultSides,
        canStepDownOrganizer: authority.isOrganizer && base.match.resultRevision === 0 && base.match.cancelledAt === null && activeResultSides,
        canRespondForHomeSquad: authority.canRespondForHomeSquad,
        canRespondForAwaySquad: authority.canRespondForAwaySquad,
        canConvertToInSquad: authority.canConvertToInSquad,
        canRemindSquad: reminderAvailability.canRemind,
        canPingSquadMember: reminderAvailability.canPingMember,
        remindSquadId: reminderAvailability.squadId,
        remindSquadAvailableAt: reminderAvailability.nextAvailableAt?.toISOString() ?? null,
        canReportResult: canReportMatchResult({
          organizerUserId: base.match.organizerUserId
        }, userId, authority) && base.match.resultRevision === 0 && resultSidesReady && base.match.cancelledAt === null && now >= matchEndsAt(base.match) && now < new Date(matchEndsAt(base.match).getTime() + RESULT_WINDOW_MS),
        canCorrectResult: canReportMatchResult({
          organizerUserId: base.match.organizerUserId
        }, userId, authority) && base.match.resultRevision > 0 && resultSidesReady && base.match.cancelledAt === null && reportWindowOpen,
        canDisputeResult: canChallengeMatchResult({
          organizerUserId: base.match.organizerUserId,
          resultReportedBy: base.match.resultReportedBy
        }, challengeAuthority) && base.match.resultRevision > 0 && resultSidesAccepted && base.match.cancelledAt === null && activeResultSides && base.match.resultDisputedAt === null && challengeWindowOpen,
        canWithdrawResultDispute: controlsDisputeOwner && base.match.resultRevision > 0 && resultSidesAccepted && base.match.cancelledAt === null && activeResultSides && base.match.resultDisputedAt !== null && challengeWindowOpen,
        canEditLineup: authority.canManageRoster,
        rsvp: viewerPlayer?.rsvp ?? null,
        isOnBench: Boolean(viewerPlayer && comingLater(viewerPlayer) && viewerPlayer.lineupSlot === null) || base.match.lineupGeneratedAt !== null && viewerPlayer !== undefined && lineupEligible(viewerPlayer) && viewerPlayer.team === null && viewerPlayer.lineupSlot === null,
        canCheckIn: canCheckInStatus && Boolean(viewerPlayer && viewerPlayer.isVerified && (viewerPlayer.rsvp === "in" || viewerPlayer.rsvp === "conditional")) && viewerPlayer?.checkedInAt === null && now >= checkinOpens && now < checkinCloses,
        hasCheckedIn: viewerPlayer?.checkedInAt !== null && viewerPlayer !== undefined,
        // CV-78. Already on the row; `hasCheckedIn` could not tell a no-show from an unrecorded match.
        attendance: viewerPlayer?.attendance ?? "unknown",
        /**
         * **CV-85. The read path the contract never had.** `ratings` held these rows the whole
         * time; nothing could ask for them, so the rating screen reopened blank and looked as
         * though a submission had been lost. Scoped to this viewer's own rows — the double-blind
         * window means nobody sees anybody else's until the reveal.
         *
         * Converted to stars here rather than on the client, so the engine's units stop at the
         * server boundary and only one place knows the mapping.
         */
        ratingsGiven: viewerRatings.flatMap(rating => {
          const row = playerRows.find(player => player.matchPlayer.userId === rating.rateeId);
          return row ? [{
            playerId: row.matchPlayer.id,
            stars: engineScoreToRatingStars(rating.overall)
          }] : [];
        }),
        /**
         * CV-131. `canRate` answers "is the window open"; this answers "has this person answered".
         * Home needs the second to know when to stop prompting, and `ratingsGiven` below cannot
         * serve it because the prompt reads summaries, not details.
         */
        hasRatedTeammates: viewerRatings.length > 0,
        newPlayersToRate: viewerRatingWindowOpen ? newPlayersToRate({
          lastSubmittedAt: lastRatingAt,
          ratedUserIds: new Set(viewerRatings.map(row => row.rateeId)),
          candidates: projectedPlayers.map(player => ({
            userId: player.userId,
            eligible: player.showAsRatingCandidateToViewer === true,
            addedAt: playerViewById.get(player.id)?.matchPlayer.createdAt.getTime() ?? null,
            presentAt: player.attendanceVouchedBy ? Date.parse(player.attendanceVouchedBy.at) : player.checkedInAt ? player.checkedInAt.getTime() : null
          }))
        }) : 0,
        ratingsReceivedCount: viewerRatingWindowOpen && viewerPlayer && attended(viewerPlayer) ? receivedByMatch.get(matchId) ?? 0 : null,
        hasRatingCandidates: projectedPlayers.some(player => player.showAsRatingCandidateToViewer === true),
        canRate: viewerRatingWindowOpen,
        canVoteMvp: viewerRatingWindowOpen && projectedPlayers.some(player => player.showAsMvpCandidateToViewer === true),
        hasVotedMvp: viewerMvpVote !== undefined,
        mvpVotePlayerId: viewerMvpVote?.candidatePlayerId ?? null
      },
      resultCardVersion: null,
      resultTeamColours: !awayRef && !match.opponentName && result?.status === 'final' ? {
        a: match.teamAColour,
        b: match.teamBColour
      } : null
    };
    if (match.awaySquadId) {
      const view = resolveSquadLineupView({
        homeSquadId: match.squadId,
        awaySquadId: match.awaySquadId,
        viewerSquadId: context.viewerSquadId,
        homeShares: item.squadMatchSettings?.homeSharesLineup ?? true,
        awayShares: item.squadMatchSettings?.awaySharesLineup ?? true,
        ...(item.squadMatchSettings && account ? {
          accountMode: account.mode
        } : {}),
        ...(item.squadMatchSettings ? {
          overrideMode: override?.mode ?? null
        } : {})
      });
      if (awaySquadUnavailable) view.visibleAway = false;
      if (item.resultTeamColours && item.squadMatchSettings) {
        const colours = {
          ...item.resultTeamColours
        };
        if (!view.visibleHome) colours.a = view.visibleAway && colours.b === 'green' ? 'white' : 'green';
        if (!view.visibleAway) colours.b = colours.a === 'white' ? 'green' : 'white';
        item.resultTeamColours = colours;
      }
      item.viewer.lineupView = item.squadMatchSettings ? view : null;
      item.viewer.lineupPreferenceRevision = item.squadMatchSettings ? account?.revision ?? 0 : null;
    }
    summaries.push(item);
  }
  const stamped = summaries.find(item => item.id === options.stampedId);
  if (stamped && (stamped.status === 'completed' || stamped.status === 'settled')) stamped.resultCardVersion = (await loadResultCardData(db, stamped.slug, now))?.version ?? null;
  return summaries;
}
