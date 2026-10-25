import { RemoveHistoryControl } from '@/components/match/remove-history-control';
import type { MatchPlayer, RsvpInput, SquadMember } from '@campus-ball/shared/contract';
import { fullTimeAttribution } from '@campus-ball/shared/match-rules';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import type { TeamMode } from '@campus-ball/shared';
import { APP_NAME } from '@campus-ball/shared/config';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { canChangeMatchVenue } from '@campus-ball/shared/match-rules';
import { VenueChangeNotice, venueChangeTime } from '@/components/match/venue-change-notice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { VouchArrivalPicker } from '@/components/match/vouch-arrival-picker';
import { AddPlayerControl } from '@/components/match/add-player-control';
import { OneSidePitch } from '@/components/lineup/one-side-pitch';
import { FormationPitch } from '@/components/lineup/formation-pitch';
import { MatchLockProgress } from '@/components/match/match-lock-progress';
import { MatchResultPanel } from '@/components/match/match-result-panel';
import { MatchRatingCard } from '@/components/rating/match-rating-card';
import { AttendanceRow } from '@/components/match/attendance-row';
import { recapDayRating } from '@/view-models/recap-rating';
import { CheckInCallout } from '@/components/match/check-in-callout';
import { FullTimeControl } from '@/components/match/full-time-control';
import { fullTimeProminence } from '@/view-models/full-time-prominence';
import { RoleRow, roleClaimantAvatarUrl } from '@/components/match/role-row';
import { RosterRow } from '@/components/match/roster-row';
import { RsvpControl } from '@/components/match/rsvp-control';
import { rsvpSideOptions } from '@/view-models/rsvp-side';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ResultCardShare } from '@/components/match/result-card-share';
import { MatchRevealBlock, MatchPodium } from '@/components/match/match-reveal-block';
import { TeamOfTheGame } from '@/components/match/team-of-the-game';
import { matchRevealAvailable } from '@/view-models/match-reveal';
import { ThemedText } from '@/components/themed-text';
import { FirstVisitHint } from '@/components/ui/first-visit-hint';
import { ActionButton } from '@/components/ui/action-button';
import { ARRIVAL_ETA_MINUTES } from '@campus-ball/shared/reminders';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { BackButton } from '@/components/ui/back-button';
import { Section } from '@/components/ui/section';
import { Screen } from '@/components/ui/screen';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { MatchupStrip } from '@/components/match/matchup-strip';
import { mapsUrl } from '@/view-models/venues';
import { acceptChoice, invitationBanner, invitationBannerApplies, invitationSide, organiserAcceptChoice, organiserInvitationBanner } from '@/view-models/invitation-banner';
import { lineupView, lineupViewToggle, visibleLineupPlayers, viewedSquadId } from '@/view-models/lineup-view';
import { benchPlayers } from '@/view-models/bench';
import { lineupEditingOpen, lineupGraceNotice, liveUpdateNotice } from '@/view-models/live-match';
import { checkInPrompt } from '@/view-models/check-in-prompt';
import { matchTitle, venueNeedsSaying } from '@/view-models/match-title';
import { useMatch } from '@/hooks/use-match';
import { useBlockedIds } from '@/hooks/use-blocked-ids';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { canShareMatch } from '@/lib/share-match';
import { loadFailureMessage } from '@/view-models/load-failure';
import { formatRating100, revealedDayScore } from '@campus-ball/shared/rating';
import { raterCountCopy } from '@/view-models/received-rating';
import { addPlayerAvailability, attendanceReview, canRemovePlayer, countsAsConfirmed } from '@campus-ball/shared/match-rules';
import { acceptsActions, canApproveGuest, canRejectGuest, cancelledMatchPresentation, cancelAvailability, closedCopy, countdownLabel, dropOutNotice, hostHandoffCandidates, lineupIsProvisional, rosterSections, separateRoster, showsPreMatchSections, showsRejoinPrompt, playedOnLabel, showsLockProgress, viewerCanManageGuests } from '@/view-models/match';

export default function MatchDetailScreen() {
  const params = useLocalSearchParams<{ id: string; omw?: string; notcoming?: string; from?: string }>();
  const matchId = typeof params.id === 'string' ? params.id : '';
  const theme = useTheme();
  const wideWeb = useWideWebLayout();
  const api = useMatchApi();
  /**
   * **CV-165b.** The roster no longer renames blocked people, so the mark is what carries the
   * state here — and it comes from the same `listUserBlocks` read every list uses, rather than
   * from the match payload, so the two cannot disagree about who is blocked.
   */
  const blocked = useBlockedIds();
  const { match, viewerId, lineupChangedAt, loading, pending, error, refresh, removeFromHistory, updateDetails, setRsvp, sayOnMyWay, remindSquad, transferHost, generateLineup, claimRole, releaseRole, cancelMatch, endMatch, undoFullTime, setMatchNotPlayed, approveGuest, rejectGuest, addPlayer, removePlayer, vouchForPlayer, correctVouchedArrival, undoVouchForPlayer, acceptInvitation, declineInvitation, convertToInSquad, setLineupView, reportMatchResult, disputeMatchResult, withdrawMatchResultDispute } = useMatch(matchId);
  // Held here rather than in RsvpControl so that control stays a pure function of props —
  // the mobile test project has no renderer. Declared above the early returns; it is a hook.
  const [handingOff, setHandingOff] = useState(false);
  // Cancelling is the one action here that cannot be undone and that changes the evening
  // for people who are not holding this phone, so it is confirmed. Deliberately unlike
  // sign-out, which CV-18 ships without a confirmation precisely because it is reversible.
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [confirmingFullTime, setConfirmingFullTime] = useState(false);
  // Owned here rather than in AddPlayerControl for the reason the hand-off state is:
  // that control stays a pure function of props, because the mobile test project has
  // no renderer at all (CN-15) and props are the only thing a test can reason about.
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [editingDetails, setEditingDetails] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [squadRoles, setSquadRoles] = useState<Map<string, SquadMember['role']>>(() => new Map());
  const squadMembers = useRef<SquadMember[]>([]);
  const memberSquadId = match ? viewedSquadId(match, viewerId) : undefined;

  // Role marks are supplemental: a failed member-list read must never make the match itself
  // unavailable. Every squad member may read this endpoint; guests simply render no mark.
  useFocusEffect(useCallback(() => {
    const squadId = memberSquadId;
    squadMembers.current = [];
    setSquadRoles(new Map());
    if (!squadId) {
      return;
    }
    let current = true;
    void api.listSquadMembers(squadId).then((members) => {
      if (current) {
        squadMembers.current = members;
        setSquadRoles(new Map(members.map((member) => [member.player.id, member.role])));
      }
    }).catch(() => {
      if (current) setSquadRoles(new Map());
    });
  return () => { current = false; };
  }, [api, memberSquadId, addingPlayer]));

  /**
   * A clock, because this screen states two things that decay while it sits open: the
   * countdown, and whether the drop-out cutoff has passed. Both were computed once at
   * render, so a screen left open said "Starts in 2h" indefinitely and kept promising a
   * free drop-out after the deadline had gone — which is the precise dishonesty CV-8
   * existed to remove.
   *
   * Ticks the clock rather than refetching. `viewer.canCheckIn` is derived server-side and
   * genuinely does need a reload to advance; that belongs in `use-match`'s hook, which is
   * Codex's, and a naive `refresh()` here would blank the screen every tick because it
   * sets `loading`. Raised rather than reached for.
   */
  const [responding, setResponding] = useState(false);
  /** The away squad's own lock number and sharing choice, asked before accepting (item 10). */
  const [awayNumber, setAwayNumber] = useState<number | null>(null);
  const [shareLineup, setShareLineup] = useState(true);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [convertMode, setConvertMode] = useState<TeamMode>('none');

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const [sideAnswer, setSideAnswer] = useState<{ matchId: string; input: RsvpInput } | null>(null);
  const [undoCandidate, setUndoCandidate] = useState<{ id: string; name: string } | null>(null);
  const [undoNotice, setUndoNotice] = useState<{ id: string; name: string } | null>(null);
  const [confirmingFullTimeUndo, setConfirmingFullTimeUndo] = useState(false);
  /**
   * #273. Seeded from the query flag the arrival nudge's actions arrive with, and only on mount:
   * a `useState` initialiser runs once, so dismissing the sheet cannot be undone by the next
   * re-render re-reading a param that is still in the URL.
   */
  const [choosingEta, setChoosingEta] = useState(params.omw === '1');
  const [confirmingNotComing, setConfirmingNotComing] = useState(params.notcoming === '1');
  const [confirmingNotPlayed, setConfirmingNotPlayed] = useState(false);
  const [vouchCandidate, setVouchCandidate] = useState<{ player: MatchPlayer; correcting: boolean } | null>(null);

  if (loading) return <CenteredLoadingScreen label="Loading match…" />;
  if (!match) return <Screen><ThemedText type="section">Match unavailable</ThemedText><ThemedText themeColor="textSecondary">{loadFailureMessage(error, 'This match could not be found.')}</ThemedText><ActionButton label="Back home" tone="secondary" onPress={() => router.replace('/')} /></Screen>;

  /**
   * CV-84. One question — *is this match still ahead of us* — asked once and answered for every
   * section that depends on it, rather than four separate status checks that can drift apart.
   */
  const live = showsPreMatchSections(match.status);
  const finished = match.status === 'completed' || match.status === 'settled';
  const endedLabel = fullTimeAttribution(match);
  const canUndoFullTime = match.viewer.canUndoFullTime === true && !!match.fullTimeUndoUntil && now < new Date(match.fullTimeUndoUntil);
  const lineupOpen = lineupEditingOpen(match, now);
  const graceNotice = lineupGraceNotice(match, now);
  const cancellation = cancelledMatchPresentation(match.status);
  const whenLabel = live ? countdownLabel(match.kickoffAt, now) : playedOnLabel(match.kickoffAt, match.squad.timezone);
  const statusPanel = (
    <Section title="Match status">
      <View style={styles.statusRow}>
        <StatusPill status={match.status} />
        <ThemedText type="small" themeColor="textSecondary">{whenLabel}</ThemedText>
      </View>
      {showsLockProgress(match) && <MatchLockProgress match={match} />}
    </Section>
  );
  const pinnedHeader = (
    <>
      <View style={styles.pinnedRow}>
        <BackButton />
        {!wideWeb && <StatusPill status={match.status} />}
      </View>
      {!wideWeb && showsLockProgress(match) && <MatchLockProgress match={match} />}
    </>
  );
  const locationHistory = (match.venueHistory?.length ?? 0) > 0 ? <Section title="Location history">
    {match.venueHistory?.map((change, index) => <ThemedText key={`${change.changedAt}-${index}`} type="small">
      {change.from.name} → {change.to.name} · {change.actorName} · {venueChangeTime(change, match.squad.timezone)}
    </ThemedText>)}
  </Section> : null;
  if (cancellation) {
    return (
      <Screen
        pinnedHeader={pinnedHeader}
        wideLayout
        wideContext={wideWeb ? (
          <View style={styles.wideRail}>
            {statusPanel}
            {canShareMatch(match) && <Section title="Share"><ShareMatchButton match={match} /></Section>}
          </View>
        ) : undefined}>
        <View style={styles.heading}>
          <ThemedText type="caption" themeColor="warning">BALL CALLED OFF</ThemedText>
          <ThemedText type="title">{match.notPlayedAt ? 'This match didn’t happen' : cancellation.title}</ThemedText>
          <ThemedText>{match.venue.name}</ThemedText>
          <ThemedText themeColor="textSecondary">{match.notPlayedAt ? 'Attendance and results do not count.' : cancellation.body}</ThemedText>
        </View>
        {locationHistory}
        <RemoveHistoryControl match={match} now={now} pending={pending} onRemove={removeFromHistory} />
        {match.viewer.canUndoNotPlayed && (!match.viewer.historyRemovalAvailableAt || now < new Date(match.viewer.historyRemovalAvailableAt)) && <ActionButton label="Undo not played" tone="secondary"
          disabled={pending} onPress={() => setConfirmingNotPlayed(true)} />}
        {confirmingNotPlayed && <AlertDialog title="Restore this match?" message="Restore its recorded attendance and results."
          onDismiss={() => setConfirmingNotPlayed(false)} actions={[
            { label: 'Keep as is', onPress: () => setConfirmingNotPlayed(false) },
            { label: 'Confirm', emphasis: 'preferred', onPress: () => { setConfirmingNotPlayed(false); void setMatchNotPlayed(true); } },
          ]} />}
        {error != null && <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not update this match.')}</ThemedText>}
      </Screen>
    );
  }
  const roster = separateRoster(match.players);
  const dropOutTerms = dropOutNotice(match, now);
  const open = acceptsActions(match.status);
  // `counts.confirmed` includes the host, and the rule uses that to avoid writing
  // "all 1 confirmed players" when nobody else has answered yet.
  const cancelOffer = cancelAvailability(match.status, match.viewer.canCancelMatch === true, match.counts.confirmed);
  const viewedSide = viewedSquadId(match, viewerId);
  const squadSideConfirmed = match.squadMatchSettings
    ? viewedSide === match.squad.id
      ? match.squadMatchSettings.homeConfirmed
      : match.squadMatchSettings.awayConfirmed
    : match.counts.confirmed;
  const pitchCapacity = match.awaySquad != null && match.maxPlayers !== null
    ? Math.floor(match.maxPlayers / 2)
    : match.maxPlayers;
  // Bound to `decideAddPlayer` by a test in `apps/web`, not transcribed from it — mobile
  // cannot import the server, which is exactly the gap CV-33 and CV-34 both fell through.
  const addOffer = addPlayerAvailability({
    status: match.status,
    isHost: match.viewer.canAddPlayer ?? (match.viewer.canManageGuests === true || match.viewer.isHost),
    maxPlayers: pitchCapacity,
    confirmed: squadSideConfirmed,
    usesWaitlist: false,
    attendanceOpen: match.viewer.canAddPlayer === true,
  });
  // CV-35. Null on everything that is not `completed` or `settled`, which is what keeps the
  // section off a match that has not been played yet.
  const review = attendanceReview({
    status: match.status,
    players: match.players,
    isHost: match.viewer.isHost,
    hasCheckedIn: match.viewer.hasCheckedIn,
    viewerId,
  });
  // Whether *this* viewer has a correction available, which is not the same as the review
  // being open: on a completed match a signed-in player who did not check in can vouch for
  // nobody, and telling them how to correct a mark they cannot touch is a dead instruction.
  const canCorrect = review?.rows.some((row) => row.canVouch) ?? false;
  const canEditLineup = match.viewer.canEditLineup ?? match.viewer.isHost;
  const lineupPlayers = visibleLineupPlayers(match, viewerId);
  const offAppOpponent = match.awaySquad == null && match.opponentName != null;
  /**
   * **Nothing to generate from — owner, 2026-09-15: "when I hit regenerate nothing happens".** After
   * accepting a challenge nobody from the squad had said they were in, so generation produced an empty
   * side and the button looked broken. A squad side with no confirmed players now says so instead.
   */
  const ownSideConfirmed = match.awaySquad
    ? match.players.filter((player) => player.squadId === viewedSquadId(match, viewerId) &&
      player.isVerified && player.rsvp === 'in').length
    : offAppOpponent ? match.players.filter(countsAsConfirmed).length : null;
  const nobodyToPlace = ownSideConfirmed === 0;
  /**
   * **CV-185. The way out of a declined challenge that keeps the match.**
   *
   * Converting restores the sides a squad match did not need — the two squads were the sides — so
   * the team mode is chosen here rather than assumed. Cancelling stays where every other
   * cancellation lives; this is the other half of what the banner promises.
   */
  async function convertDeclined() {
    if (responding) return;
    setResponding(true);
    setResponseError(null);
    try {
      await convertToInSquad({ teamMode: convertMode });
    } catch {
      setResponseError('Could not convert this match. Try again.');
    } finally {
      setResponding(false);
    }
  }

  async function answerInvitation(answer: 'accept' | 'decline') {
    if (responding) return;
    setResponding(true);
    setResponseError(null);
    try {
      if (answer === 'accept') {
        /**
         * **An organiser fixture is accepted through the side-neutral field**, and names the side.
         * `writeOpponentResponse` reads `minPlayers` rather than `awayMinPlayers` once
         * `organizerUserId` is set, requires settings for every organiser fixture, and refuses
         * without `actingSquadId` when one person controls both squads.
         */
        const organisedSide = organised && (viewerSide === 'home' || viewerSide === 'away')
          ? viewerSide
          : null;
        if (organisedSide !== null) {
          const choice = organiserAcceptChoice(match!, organisedSide);
          const actingSquadId = organisedSide === 'home' ? match!.squad.id : match!.awaySquad?.id;
          await acceptInvitation({
            ...(choice.kind === 'number' ? { minPlayers: awayNumber ?? choice.initial } : {}),
            shareLineupWithOpponent: shareLineup,
            ...(actingSquadId === undefined ? {} : { actingSquadId }),
          });
        } else {
          const choice = acceptChoice(match!);
          await acceptInvitation(choice.kind === 'number'
            ? { awayMinPlayers: awayNumber ?? choice.initial, shareLineupWithOpponent: shareLineup }
            : undefined);
        }
      } else {
        await declineInvitation();
      }
    } catch {
      // `useMatch` already surfaces the server's reason through `error`; this only says the
      // attempt ended, so the buttons come back.
      setResponseError('Could not answer this invitation. Try again.');
    } finally {
      setResponding(false);
    }
  }

  /**
   * **CV-185. The invitation, said once and near the top.**
   *
   * A challenge has a state the rest of the screen cannot explain: the away squad has not answered
   * yet, or said no. Everything below — the roster filling, the lock threshold — reads differently
   * depending on which, so it is stated before any of it rather than inferred from a missing lock.
   */
  /** `awaySquad` is optional on the wire as well as nullable, so one narrowing serves both. */
  const awaySquad = match.awaySquad ?? null;
  const invitation = match.opponentResponse ?? null;
  /** Which side the viewer is on, for the crest that carries the "you" mark. */
  const viewerSide = invitationSide(match, viewerId);
  /**
   * **A neutral organiser's fixture is answered by both squads**, so the away response alone
   * cannot drive this block: on an ordinary challenge the home squad is the one asking, and here
   * it is one of the two being asked. `organiserInvitationBanner` carries that difference.
   */
  const organised = (match.organizerId ?? null) !== null;
  const ownResponse = !organised
    ? invitation
    : viewerSide === 'home'
      ? match.homeSquadResponse ?? null
      : viewerSide === 'away'
        ? invitation
        : null;
  const banner = !invitationBannerApplies(match.status)
    ? null
    : organised
      ? organiserInvitationBanner(match, viewerId)
      : invitation === null
        ? null
        : invitationBanner(match, invitation.status, viewerId);

  // Owner, 2026-09-29: check-in is what makes a match count, so it is asked first while it is open.
  const checkInCall = checkInPrompt(match, now);
  const rsvpSides = rsvpSideOptions(match);
  const requestRsvp = (input: RsvpInput) => {
    if (pending || !open) return;
    if (rsvpSides) setSideAnswer({ matchId: match.id, input });
    else void setRsvp(input);
  };
  const sideChoice = rsvpSides && sideAnswer?.matchId === match.id ? {
    sides: rsvpSides,
    rsvp: sideAnswer.input.rsvp,
    onCancel: () => setSideAnswer(null),
    onChoose: (squadId: string) => {
      if (pending || !open || !rsvpSides.some(side => side.id === squadId)) return;
      setSideAnswer(null);
      void setRsvp({ ...sideAnswer.input, squadId });
    },
  } : null;
  const rsvpPanel = finished ? null : (
    <Section title={live ? 'Your RSVP' : null}>
      {dropOutTerms && <ThemedText themeColor={dropOutTerms.tone === 'warning' ? 'warning' : 'textSecondary'}>{dropOutTerms.text}</ThemedText>}
      {!open && <ThemedText themeColor="textSecondary">{closedCopy(match.status)}</ThemedText>}
      {open && <FirstVisitHint id="match-rsvp" />}
      {open && <RsvpControl
        value={match.viewer.rsvp}
        kickoffAt={match.kickoffAt} timeZone={match.squad.timezone} arrangedArrivalAt={match.players.find(player => player.userId === viewerId)?.arrangedArrivalAt}
        disabled={pending}
        onChange={requestRsvp}
        sideChoice={sideChoice}
        host={match.viewer.isHost ? {
          choosing: handingOff,
          candidates: hostHandoffCandidates(match, viewerId),
          onStart: () => setHandingOff(true),
          onCancel: () => setHandingOff(false),
          onHandOff: (nomineeId) => { setHandingOff(false); void transferHost({ nomineeId }); },
        } : null}
      />}
    </Section>
  );
  const checkInPanel = !live || checkInCall ? null : (
    <Section title="Check-in">
      {match.viewer.hasCheckedIn ? (
        <ThemedText themeColor="textSecondary">You are checked in.</ThemedText>
      ) : match.viewer.canCheckIn ? (
        <>
          <ThemedText themeColor="textSecondary">Check-in is open.</ThemedText>
          <ActionButton label="Open check-in" onPress={() => router.push(`/check-in/${match.id}` as never)} />
        </>
      ) : (
        <ThemedText themeColor="textSecondary">Check-in opens 30 minutes before kickoff.</ThemedText>
      )}
    </Section>
  );
  const rolesPanel = finished && !match.roles.some(role => role.claimedBy !== null) ? null : (
    <Section title="Match roles">
      {match.roles.map((role) => <RoleRow key={role.kind} role={role} avatarUrl={roleClaimantAvatarUrl(role, match.players)} viewerId={viewerId} disabled={pending} open={open} onClaim={() => claimRole({ kind: role.kind })} onRelease={() => releaseRole({ kind: role.kind })} />)}
    </Section>
  );
  const remindPanel = match.viewer.remindSquadId &&
    (match.viewer.canRemindSquad === true || match.viewer.remindSquadAvailableAt) ? (
      <Section title="Reach the squad">
        {match.awaySquad && <ThemedText type="caption" themeColor="textSecondary">
          {match.viewer.remindSquadId === match.squad.id ? match.squad.name : match.awaySquad.name}
        </ThemedText>}
        {match.viewer.remindSquadAvailableAt && !match.viewer.canRemindSquad && (
          <ThemedText themeColor="textSecondary">
            Available again at {new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
              .format(new Date(match.viewer.remindSquadAvailableAt))}.
          </ThemedText>
        )}
        <ActionButton
          label={pending ? 'Sending…' : 'Remind the squad'}
          disabled={pending || match.viewer.canRemindSquad !== true}
          onPress={() => { void remindSquad({ squadId: match.viewer.remindSquadId ?? undefined }); }}
        />
      </Section>
    ) : null;
  const fullTimePlacement = fullTimeProminence(match, now);
  const prominentFullTime = fullTimePlacement === 'prominent';
  const fullTimePanel = fullTimePlacement !== 'hidden' ? <FullTimeControl prominent={prominentFullTime}
    pending={pending} onConfirm={() => setConfirmingFullTime(true)} /> : null;
  const wideContext = wideWeb ? (
    <View style={styles.wideRail}>
      {prominentFullTime && fullTimePanel}
      {statusPanel}
      {checkInCall && (
        <CheckInCallout prompt={checkInCall} onCheckIn={() => router.push(`/check-in/${match.id}?start=1` as never)} />
      )}
      {!prominentFullTime && fullTimePanel}
      {rsvpPanel}
      {remindPanel}
      {checkInPanel}
      {rolesPanel}
      {canShareMatch(match) && <Section title="Share"><ShareMatchButton match={match} /></Section>}
    </View>
  ) : undefined;

  return (
    <Screen pinnedHeader={pinnedHeader} wideLayout wideContext={wideContext}>
      {!wideWeb && prominentFullTime && fullTimePanel}
      <VenueChangeNotice match={match} now={now} />
      {match.viewer.canManageMatch && canChangeMatchVenue(match, now) && <ActionButton label="Change location"
        tone="secondary" onPress={() => router.push(`/match/${match.id}/location` as never)} />}
      {locationHistory}
      {endedLabel && <Section title="Full time">
        <ThemedText themeColor="textSecondary">{endedLabel}</ThemedText>
        {canUndoFullTime && <ActionButton label="Undo Full time" tone="secondary" disabled={pending}
          onPress={() => setConfirmingFullTimeUndo(true)} />}
      </Section>}
      {/*
        **The two answers that are not "I'm here" — #273.**

        Both arrive from a notification action, and both are a sentence and a tap rather than a
        screen: "On my way" needs one number, "Not coming" needs one confirmation. The house
        dialog is what CV-181 chose for exactly this.
      */}
      {choosingEta && <AlertDialog
        title="How long until you're there?"
        message="Your squad sees this on the match, and we stop asking until then."
        onDismiss={() => setChoosingEta(false)}
        actions={[
          ...ARRIVAL_ETA_MINUTES.map((minutes) => ({
            label: `${minutes} min`,
            emphasis: 'preferred' as const,
            onPress: () => { setChoosingEta(false); void sayOnMyWay({ etaMinutes: minutes }); },
          })),
          { label: 'Cancel', onPress: () => setChoosingEta(false) },
        ]} />}
      {/*
        **The cost is stated, and it is `dropOutNotice`'s own words rather than new ones.**

        That rule already decides whether dropping out is free or counts, and its warning form
        says both halves of the truth — "Dropping out now counts as a no-show. Still worth doing —
        it opens a pitch place for the bench." Writing a second sentence here would have been a
        second copy of a rule that changes with the clock, and a kinder-sounding one would have
        made the destructive action read as free.
      */}
      {confirmingNotComing && <AlertDialog
        title="Not coming today?"
        message={dropOutTerms?.text ?? 'Your place opens up for someone on the bench.'}
        onDismiss={() => setConfirmingNotComing(false)}
        actions={[
          { label: 'Never mind', onPress: () => setConfirmingNotComing(false) },
          {
            label: "I'm out",
            emphasis: 'destructive',
            onPress: () => { setConfirmingNotComing(false); void setRsvp({ rsvp: 'out' }); },
          },
        ]} />}
      {confirmingFullTimeUndo && <AlertDialog title="Resume the match?"
        message="The match returns to live and its attendance and ratings deadlines move back to the open-ended schedule."
        onDismiss={() => setConfirmingFullTimeUndo(false)} actions={[
          { label: 'Keep ended', onPress: () => setConfirmingFullTimeUndo(false) },
          { label: 'Undo Full time', emphasis: 'preferred', onPress: () => { setConfirmingFullTimeUndo(false); void undoFullTime(); } },
        ]} />}
      <MatchRatingCard match={match} />
      {confirmingFullTime && (
        <AlertDialog
          title="End the match now?"
          message="Ratings open right away."
          onDismiss={() => setConfirmingFullTime(false)}
          actions={[
            { label: 'Not yet', onPress: () => setConfirmingFullTime(false) },
            {
              label: 'Full time',
              emphasis: 'preferred',
              onPress: () => {
                setConfirmingFullTime(false);
                void endMatch();
              },
            },
          ]}
        />
      )}
      {/* From full time, not only after the reveal (owner, 2026-10-14): the share is how the group chat hears ratings are open. */}
      {/* The explanation stays at the top when it changes what the screen means; the controls to mark or
          restore a match live at the bottom, so Rate players leads a finished match (owner, 2026-10-18). */}
      {(match.notPlayedAt || match.attendanceUnrecorded) && (
        <Section title={match.notPlayedAt ? 'This match didn’t happen' : 'Match played status'}>
          <ThemedText themeColor="textSecondary">
            {match.notPlayedAt ? 'Attendance and results do not count.' : 'No attendance recorded. Results stay hidden until someone is confirmed as having played.'}
          </ThemedText>
        </Section>
      )}
      {confirmingNotPlayed && <AlertDialog title={match.viewer.canUndoNotPlayed ? 'Restore this match?' : 'This match didn’t happen?'}
        message={match.viewer.canUndoNotPlayed ? 'Restore its recorded attendance and results.' : 'Remove attendance penalties, ratings and results. A match controller can undo this within 72 hours.'}
        onDismiss={() => setConfirmingNotPlayed(false)} actions={[
          { label: 'Keep as is', onPress: () => setConfirmingNotPlayed(false) },
          { label: 'Confirm', emphasis: match.viewer.canUndoNotPlayed ? 'preferred' : 'destructive', onPress: () => { setConfirmingNotPlayed(false); void setMatchNotPlayed(match.viewer.canUndoNotPlayed === true); } },
        ]} />}
      {finished && !match.attendanceUnrecorded && (
        <>
          {/* Owner, 10-21: the podium is always the first thing on a revealed match, whichever way it was opened. */}
          {matchRevealAvailable(match) && <MatchPodium match={match} />}
          {matchRevealAvailable(match) && params.from === 'ratings' ? <>
            <MatchRevealBlock match={match} viewerId={viewerId} ratingsFirst />
            <TeamOfTheGame match={match} viewerId={viewerId} />
          </> : !matchRevealAvailable(match) ? <Section title={match.title?.trim() || matchTitle(match)}>
            <ResultCardShare match={match} />
          </Section> : null}
        </>
      )}
      {!wideWeb && checkInCall && (
        <CheckInCallout prompt={checkInCall} onCheckIn={() => router.push(`/check-in/${match.id}?start=1` as never)} />
      )}
      {!wideWeb && !prominentFullTime && fullTimePanel}
      {/*
        **CV-185. A challenge is named by who is playing, not by where — the owner's note.**

        For an in-squad match the venue is the only thing that distinguishes one Tuesday from
        another, so it stays the title. For a squad match the opponent is the whole point, and the
        venue drops to the line below with the time.
      */}
      {!finished && <View style={styles.heading}>
        {/*
          **Owner review 3, replacing yesterday's caption rather than joining it.** A line of text
          reading "You are Riverside FC" under a title naming both squads did not answer *"I still
          can't tell what team I am on"* — it put the answer where the eye was not. The strip carries
          crests and marks the viewer's own squad with the pitch's own star.

          A squad match is titled by the strip, because the matchup *is* the title. A home-only
          match keeps the venue as its title — the only thing telling one Tuesday from another —
          and the strip above it adds the squad, which that screen never stated at all.
        */}
        {/*
          **Its own card — the owner asked whether it needed one, and it does.** Sat bare above the
          venue line it read as loose type rather than as the thing naming the match, and it is the
          only block on this screen carrying identity rather than state.
        */}
        <View style={[styles.matchup, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <MatchupStrip home={match.squad} away={awaySquad} opponentName={match.opponentName} viewerSide={viewerSide} />
          {venueNeedsSaying(match) && (
            <ThemedText type="small" themeColor="textSecondary">
              {`${match.venue.name} · ${whenLabel}`}
            </ThemedText>
          )}
          {match.headToHead && (
            <View style={[styles.matchupRecord, { borderTopColor: theme.divider }]}>
              <ThemedText type="caption" themeColor="textSecondary">HEAD TO HEAD</ThemedText>
              <ThemedText type="smallBold">
                {match.headToHead.wins + match.headToHead.draws + match.headToHead.losses === 0
                  ? 'First meeting'
                  : `${match.headToHead.wins} W  ·  ${match.headToHead.draws} D  ·  ${match.headToHead.losses} L`}
              </ThemedText>
            </View>
          )}
        </View>
        {awaySquad === null && match.title != null && <ThemedText type="title">{match.title}</ThemedText>}
        {match.opponentName != null && (
          <ThemedText type="small" themeColor="textSecondary">
            {`${match.opponentName} isn't on ${APP_NAME}, so there's no invitation or away lineup, and this match won't count toward your squad's record.`}
          </ThemedText>
        )}
        {!venueNeedsSaying(match) && (
            <>
              <ThemedText type="title">{match.venue.name}</ThemedText>
              <ThemedText themeColor="textSecondary">{whenLabel}</ThemedText>
            </>
          )}
      </View>}

      {(match.counts.comingLater ?? 0) > 0 && <ThemedText type="small" themeColor="textSecondary">{`+${match.counts.comingLater} coming later · on the bench until arrival`}</ThemedText>}

      {/* Squad pitches (owner, 2026-09-28): directions without a map inside the app. */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${match.venue.name} in Maps`}
        onPress={() => { void Linking.openURL(mapsUrl(match.venue, Platform.OS)); }}
        style={({ pressed }) => [styles.mapsLink, pressed && { opacity: 0.7 }]}>
        <ThemedText type="smallBold" themeColor="primary">Open in Maps ›</ThemedText>
      </Pressable>

      {awaySquad !== null && banner !== null && (
        <View style={ownResponse?.status === 'accepted'
          ? [styles.acceptedInvitation, { borderColor: theme.primary, backgroundColor: theme.backgroundSelected }]
          : [styles.invitation, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          {ownResponse?.status === 'accepted' ? (
            <>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>✓</ThemedText>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>{banner.body}</ThemedText>
            </>
          ) : (
            <>
              <ThemedText type="caption" themeColor={banner?.isWarning ? 'warning' : 'primary'}>
                {banner?.heading}
              </ThemedText>
              <ThemedText themeColor="textSecondary">{banner?.body}</ThemedText>
            </>
          )}
          {banner?.showsAnswer === true && (() => {
            const choice = organised && (viewerSide === 'home' || viewerSide === 'away')
              ? organiserAcceptChoice(match, viewerSide)
              : acceptChoice(match);
            if (choice.kind === 'plain') return null;
            if (choice.kind === 'full') {
              return (
                <ThemedText type="small" themeColor="warning">
                  {`${choice.opponentName} has filled the match's capacity, so there is no room for your squad's number.`}
                </ThemedText>
              );
            }
            const value = awayNumber ?? choice.initial;
            return (
              <View style={styles.acceptChoices}>
                <ThemedText type="smallBold">How many does your squad need to lock?</ThemedText>
                <View style={styles.stepper}>
                  <ActionButton label="−" tone="secondary" disabled={responding || value <= choice.min}
                    onPress={() => setAwayNumber(Math.max(choice.min, value - 1))} />
                  <ThemedText type="section" accessibilityLabel={`Your squad needs ${value}`}>{value}</ThemedText>
                  <ActionButton label="+" tone="secondary" disabled={responding || value >= choice.max}
                    onPress={() => setAwayNumber(Math.min(choice.max, value + 1))} />
                </View>
                <View style={styles.shareRow}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.shareCopy}>
                    {`Share our lineup with ${choice.opponentName}`}
                  </ThemedText>
                  <Switch
                    accessibilityLabel={`Share our lineup with ${choice.opponentName}`}
                    value={shareLineup}
                    disabled={responding}
                    onValueChange={setShareLineup}
                    trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
                  />
                </View>
              </View>
            );
          })()}
          {banner?.showsAnswer === true && (
            <View style={styles.invitationActions}>
              <ActionButton
                label={responding ? 'Answering…' : 'Accept'}
                disabled={responding}
                onPress={() => { void answerInvitation('accept'); }}
              />
              <ActionButton
                label="Decline"
                tone="secondary"
                disabled={responding}
                onPress={() => { void answerInvitation('decline'); }}
              />
            </View>
          )}
          {invitation?.status === 'declined' && match.viewer.canConvertToInSquad === true && (
            <View style={styles.convert}>
              <ThemedText type="caption" themeColor="textSecondary">
                Keep the match for your own squad — pick how sides are made.
              </ThemedText>
              <View style={styles.invitationActions}>
                {(['none', 'draft', 'auto'] as TeamMode[]).map((mode) => (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    accessibilityState={{ selected: convertMode === mode }}
                    onPress={() => setConvertMode(mode)}
                    style={[styles.convertChoice, { borderColor: convertMode === mode ? theme.primary : theme.border }]}>
                    <ThemedText type="caption" themeColor={convertMode === mode ? 'primary' : 'textSecondary'}>{mode}</ThemedText>
                  </Pressable>
                ))}
              </View>
              <ActionButton
                label={responding ? 'Converting…' : 'Convert to an in-squad match'}
                disabled={responding}
                onPress={() => { void convertDeclined(); }}
              />
            </View>
          )}
          {responseError !== null && <ThemedText type="caption" themeColor="warning">{responseError}</ThemedText>}
        </View>
      )}
      {/* Walk-through, 2026-09-15: "No result reported yet" showed on a match that had not kicked off. */}
      {match.result != null && (match.result.status !== 'unreported' || !live) && (
        <Section title={finished ? null : 'Match result'} style={finished ? styles.compactResult : undefined}>
          <MatchResultPanel
            match={match}
            disabled={pending}
            onReport={reportMatchResult}
            onDispute={(input) => { void disputeMatchResult(input); }}
            onWithdraw={(input) => { void withdrawMatchResultDispute(input); }}
          />
        </Section>
      )}
      {/*
        CV-101b. When you are out, the re-join lives above the fold too, not only in the RSVP
        control below the lineup — a full scroll away, where the owner read it as unavailable.
        This does not replace the control below; it makes the action reachable without hunting,
        and it is green per CV-101a because re-join is the action to take from the out state.
        Gated on `showsRejoinPrompt`, which shares `acceptsMatchActions` with the control so it
        cannot offer a tap the server would refuse.
      */}
      {!wideWeb && showsRejoinPrompt(match.status, match.viewer.rsvp) && (
        <View style={styles.rejoin}>
          <ThemedText themeColor="textSecondary">You are out of this match.</ThemedText>
          <ActionButton
            label="I'm in — back in the match"
            accessibilityLabel="Re-join this match"
            disabled={pending}
            onPress={() => requestRsvp({ rsvp: 'in' })}
          />
        </View>
      )}
      <Section
        title="Lineup"
        trailing={lineupIsProvisional(match)
          ? <ThemedText type="small" themeColor="warning">Provisional</ThemedText>
          : match.lineup.generatedAt !== null && match.lineup.isStale
            ? <ThemedText type="small" themeColor="warning">Needs refreshing</ThemedText>
            : null}>
        {/*
          CV-185. Two teams on one pitch is the right drawing when both halves are ours to
          arrange. In a squad match they are not: until the other squad has placed someone, half
          the pitch is empty, and an empty half reads as a bug rather than as a wait. So that case
          gets the whole pitch for one side, angled, and says who is missing underneath.
        */}
        {/*
          **The view choice — the owner's last item from review 4.**

          Offered only where a choice exists: the opposition must actually be visible to this
          viewer. When the other squad keeps its lineup private the server redacts it, and a
          "show both" control would promise a view the server will not serve.
        */}
        {lineupViewToggle(match).kind !== 'hidden' && (
          <View style={styles.viewChoice}>
            {/*
              **The saved choice, not the drawing.** The label read what the pitch shows, and the
              pitch also shows one side when the opponent shares but has placed nobody — so a home
              reader on "both" saw "Show both squads", and pressing it re-saved the mode already
              set. Found by driving the real screen, not by testing the predicate.
            */}
            {/*
              **Both choices on screen, the active one in green — owner, 2026-09-15:** "whatever is being
              applied should be in green so I know what I have mine set to". One button naming the other
              mode never said which was current. Against a private opponent "Only ours" is what applies,
              so it shows active and "Both squads" is disabled with the reason below.
            */}
            {(() => {
              const toggle = lineupViewToggle(match);
              const saved = (match.viewer.lineupView?.mode ?? 'both') as 'both' | 'ours';
              const active = toggle.kind === 'unavailable' ? 'ours' : saved;
              const choose = (mode: 'both' | 'ours') => {
                if (mode === active || toggle.kind !== 'available') return;
                void setLineupView({
                  mode,
                  sideSquadId: viewedSquadId(match, viewerId),
                  expectedPreferenceRevision: match.viewer.lineupPreferenceRevision ?? 0,
                });
              };
              return (
                <View style={styles.viewChoiceRow}>
                  {(['both', 'ours'] as const).map((mode) => (
                    <View key={mode} style={styles.viewChoiceOption}>
                      <ActionButton
                        label={mode === 'both' ? 'Both squads' : 'Only ours'}
                        accessibilityState={{ selected: mode === active }}
                        tone={mode === active ? 'primary' : 'secondary'}
                        disabled={pending || (toggle.kind === 'unavailable' && mode === 'both')}
                        onPress={() => choose(mode)}
                      />
                    </View>
                  ))}
                </View>
              );
            })()}
            {(() => {
              const toggle = lineupViewToggle(match);
              return toggle.kind === 'unavailable'
                ? <ThemedText type="small" themeColor="textSecondary">{toggle.reason}</ThemedText>
                : null;
            })()}
          </View>
        )}
        {/*
          **"Updated just now" — owner, 2026-09-22.** While a match is being played the screen
          reloads itself, so a substitute watching from the touchline can see the change land. The
          note says which of the two it was: the picture moved, rather than the reader arriving. It
          expires on its own; a permanent "updated" would make the next change invisible.
        */}
        {(() => {
          const notice = liveUpdateNotice(lineupChangedAt, new Date());
          return notice === null ? null : (
            <ThemedText type="caption" themeColor="primary" accessibilityRole="alert">{notice}</ThemedText>
          );
        })()}
        {lineupView(match, viewerId) === 'own-side-only' ? (
          // Angled or flat, the viewer's saved choice (owner, 2026-09-30); the switch sits above it.
          <OneSidePitch
            players={lineupPlayers}
            // #273. Same gate as the two-sided pitch below: fade only while the match is live,
            // which is exactly when the server is asking these players where they are.
            showArrival={match.status === 'live'}
            opponentName={offAppOpponent ? match.opponentName : null}
            squadName={viewedSquadId(match, viewerId) === match.squad.id
              ? match.squad.name
              : match.awaySquad?.name ?? match.squad.name}
            /*
              The viewed side's own shirt. This passed `a` unconditionally, so an away viewer saw
              their own squad wearing the home colour — the same one-sided assumption that collapsed
              the away geometry, in a second place.
            */
            colour={viewedSquadId(match, viewerId) === match.squad.id
              ? match.lineup.teamColours.a
              : match.lineup.teamColours.b}
            viewerId={viewerId}
          />
        ) : (
          <FormationPitch
            players={lineupPlayers}
            viewerId={viewerId}
            generated={match.lineup.generatedAt !== null}
            editing={match.lockedAt === null}
            teamColours={match.lineup.teamColours}
            /*
              **#273. `status === 'live'`, which is deliberately not the `live` flag above.**
              That one is `showsPreMatchSections` — "is this match still ahead of us" — and would
              turn every marker grey on a lineup for a match nobody has travelled to yet.

              This is the same condition the server nudges on: `reminderDisposition` only marks an
              arrival nudge due while the match is live. So the pitch fades exactly the players
              who are being asked where they are, and stops the moment the asking stops.
            */
            showArrival={match.status === 'live'}
          />
        )}
        {/*
          **The bench, for the people on it — owner, 2026-09-22.** A substitute wants one fact from
          this screen: does the manager have me down as available. It sits under the pitch because
          that is the drawing it belongs to, and it says nothing at all until somebody has been
          placed — before that, nobody is benched.
        */}
        {(() => {
          // Partition the very same roster the pitch above receives, including both teams when
          // both are visible. Attendance filtering belongs upstream for both pitch and bench.
          const bench = benchPlayers(lineupPlayers);
          return bench.length === 0 ? null : (
            <View style={styles.bench}>
              <ThemedText type="caption" themeColor="textSecondary">{`BENCH · ${bench.length}`}</ThemedText>
              <View style={styles.benchPlayers}>
                {bench.map((player) => (
                  <View key={player.id} style={[styles.benchPlayer, { borderColor: theme.border }]}>
                    <ThemedText type="small">{`${player.jerseyNo == null ? '' : `#${player.jerseyNo} · `}${player.displayName}`}</ThemedText>
                  </View>
                ))}
              </View>
              {lineupOpen && canEditLineup && <ActionButton label="Manage bench / substitutions" tone="secondary" onPress={() => router.push(`/lineup/${match.id}` as never)} />}
            </View>
          );
        })()}
        {graceNotice && <ThemedText type="small" themeColor="textSecondary">{graceNotice}</ThemedText>}
        {match.lineup.afterFullTimeEdit && <ThemedText type="small" themeColor="textSecondary">
          {`Edited after full time by ${match.lineup.afterFullTimeEdit.displayName}`}
        </ThemedText>}
        {lineupOpen && canEditLineup && match.status === 'completed' && !match.awaySquad && !offAppOpponent
          && !(lineupPlayers.some(player => player.team === 'a') && lineupPlayers.some(player => player.team === 'b')) && (
          <View style={styles.lineupActions}>
            <ThemedText type="small">Split the players into the two kits so the score matches who played on each side.</ThemedText>
            <ActionButton label="Split into Team A / Team B" tone="secondary" onPress={() => router.push(`/lineup/${match.id}` as never)} />
          </View>
        )}
        {lineupOpen && canEditLineup && match.lockedAt === null && match.lineup.generatedAt === null && (
          <View style={[styles.lineupChoice, { backgroundColor: theme.backgroundSelected, borderColor: theme.border }]}>
            <ThemedText type="label">Start a provisional lineup</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {offAppOpponent
                ? 'Place your confirmed squad on one side now. Automatic positions update as confirmations change, then become final when the match locks.'
                : 'Build with the confirmed players now. Automatic proposals update as confirmations change, then become final when the match locks.'}
            </ThemedText>
            {nobodyToPlace ? (
              <ThemedText type="small" themeColor="warning">
                Nobody from your squad is in yet. Automatic needs confirmed players — say you're in below first.
              </ThemedText>
            ) : (
              <ActionButton
                label={pending ? (offAppOpponent ? 'Placing our side…' : 'Balancing teams…')
                  : (offAppOpponent ? 'Automatic · Place our side' : 'Automatic · Balance teams')}
                disabled={pending}
                onPress={() => { void generateLineup({ expectedRevision: match.lineup.revision }); }}
              />
            )}
            <ActionButton label="Manual · Build it myself" tone="secondary" onPress={() => router.push(`/lineup/${match.id}` as never)} />
          </View>
        )}
        {lineupOpen && canEditLineup && match.lockedAt !== null && match.lineup.generatedAt === null && (
          <View style={[styles.lineupChoice, { backgroundColor: theme.backgroundSelected, borderColor: theme.border }]}>
            <ThemedText type="label">Choose how to build the lineup</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {offAppOpponent
                ? 'Automatic places your confirmed squad on one side now. Manual opens the pitch editor so you stay in control.'
                : 'Automatic balances the confirmed players now. Manual opens the pitch editor so you stay in control.'}
            </ThemedText>
            {nobodyToPlace ? (
              <ThemedText type="small" themeColor="warning">
                Nobody from your squad is in yet. Automatic needs confirmed players — say you're in below first.
              </ThemedText>
            ) : (
              <ActionButton
                label={pending ? (offAppOpponent ? 'Placing our side…' : 'Balancing teams…')
                  : (offAppOpponent ? 'Automatic · Place our side' : 'Automatic · Balance teams')}
                disabled={pending}
                onPress={() => { void generateLineup({ expectedRevision: match.lineup.revision }); }}
              />
            )}
            <ActionButton label="Manual · Build it myself" tone="secondary" onPress={() => router.push(`/lineup/${match.id}` as never)} />
          </View>
        )}
        {lineupOpen && canEditLineup && match.lineup.generatedAt !== null && (
          <View style={styles.lineupActions}>
            <ActionButton label="Edit lineup" tone="secondary" onPress={() => router.push(`/lineup/${match.id}` as never)} />
            {nobodyToPlace ? (
              <ThemedText type="small" themeColor="warning">
                Nobody from your squad is in yet, so there is no lineup to balance.
              </ThemedText>
            ) : (
              <ActionButton
                label={pending ? 'Regenerating…' : offAppOpponent ? 'Regenerate our lineup' : 'Regenerate balanced lineup'}
                disabled={pending}
                onPress={() => { void generateLineup({ expectedRevision: match.lineup.revision }); }}
              />
            )}
          </View>
        )}
      </Section>
      {!wideWeb && canShareMatch(match) && <ShareMatchButton match={match} />}
      {error !== null && <View style={styles.error}><ThemedText>{loadFailureMessage(error, 'Could not load this match.')}</ThemedText><ActionButton label="Reload" tone="secondary" onPress={refresh} /></View>}
      {/*
        CV-72, moved to the top of the screen — owner's call, 2026-08-19. It sat below Recap,
        the closed RSVP copy, Match roles, the roster and Add player, which meant rating was
        the one thing on a finished match's screen that took the most scrolling to reach, on
        the one screen whose whole reason to open is often to rate. Its own section still,
        for the reason below — just first, not last.

        **Its own section, because the first attempt put it inside the check-in chain and
        that made it unreachable for everybody it was for.** The chain began `hasCheckedIn ?
        … : canRate ? …`, and `canRate` is a subset of `hasCheckedIn` — the server only lets
        a checked-in player rate. So the first branch won every time and the control never
        rendered once. Check-in and rating are also not one seam at two hours: `hasCheckedIn`
        stays true forever, so that section keeps saying "You are checked in" long after the
        match; rating is a different question with its own window.
      */}
      {/**
        **CV-154 — the ratings you were given, rendered for the first time.**

        `ratingReceived` has been computed on the server (`match/service.ts`), computed identically
        in the mock, and carried in the contract since CV-37. **Every client read it as `null` and
        no screen rendered it**, so the average you were given and the names of everyone who rated
        you were calculated, sent to the device, and discarded. This is §12's unreachable-code rule
        for the fourth time — after CV-72, CV-68 and CV-77 — and the longest-lived of them.

        #301: the open rating card already handles pending ratings. Do not add a second,
        actionless "Your ratings" section just to repeat the hidden-until-reveal explanation.

        **`not_enough` never says how many rated you.** `MIN_RATERS_TO_APPLY` is 3 so a rating
        cannot be traced to a person; "one more and it shows" would leak exactly what the
        threshold protects. It says the figure is withheld and stops there.

        **Names without numbers, which is the shape the contract already chose.** `raterNames` is
        a sorted list and the average is a single figure — there is no per-rater breakdown to show,
        and building one would undo the anonymity the whole rating design is built on. CV-161 moves
        that list behind an explicit tap so ten names do not become a paragraph in this long screen.
      */}
      {!matchRevealAvailable(match) && match.ratingReceived && match.ratingReceived.status !== 'pending' && (
        <Section title="Your ratings">
          {match.ratingReceived.status === 'not_enough' && (
            <ThemedText themeColor="textSecondary">
              Too few people rated this match to show a figure without saying who gave what.
            </ThemedText>
          )}
          {match.ratingReceived.status === 'revealed' && (
            <>
              <ThemedText type="title">{formatRating100((revealedDayScore(match.ratingReceived) ?? 0) / 10, 'ten')}</ThemedText>
              <ThemedText themeColor="textSecondary">
                {raterCountCopy(match.ratingReceived.raterNames)}
              </ThemedText>
              <ActionButton
                label="See who rated you"
                tone="secondary"
                onPress={() => router.push(`/ratings-received/${match.id}` as never)}
              />
            </>
          )}
        </Section>
      )}
      {!matchRevealAvailable(match) && match.mvpResult?.status === 'revealed' && (
        <Section title="Match MVP">
          {match.mvpResult.contests.map((contest, index) => (
            <View key={contest.squad?.id ?? `overall:${index}`} style={styles.mvpResult}>
              {contest.squad && <ThemedText type="label">{contest.squad.name}</ThemedText>}
              {contest.outcome.status === 'not_enough' ? (
                <ThemedText themeColor="textSecondary">Not enough votes to name an MVP.</ThemedText>
              ) : (
                <>
                  <ThemedText type="section">
                    {contest.outcome.winners.length > 1 ? 'Joint MVPs' : 'MVP'}
                  </ThemedText>
                  <ThemedText>
                    {contest.outcome.winners.map((winner) => winner.displayName).join(' & ')}
                  </ThemedText>
                </>
              )}
            </View>
          ))}
        </Section>
      )}
      {params.from !== 'ratings' && matchRevealAvailable(match) && <>
        <MatchRevealBlock match={match} viewerId={viewerId} />
        <TeamOfTheGame match={match} viewerId={viewerId} />
      </>}
      {/* Above the RSVP section on purpose — the record of what happened belongs before
          the now-closed controls that used to decide it, not after them. */}
      {review && (
        <Section title="Recap">
          {review.summary && <ThemedText themeColor="textSecondary">{review.summary}</ThemedText>}
          {review.rows.length === 0 ? (
            /* Says what is missing and not why. The client cannot tell "never locked" from
               "attendance close has not run", and guessing between them here would state a
               cause to the one person best placed to notice it is wrong. */
            <ThemedText themeColor="textSecondary">No attendance was recorded for this ball.</ThemedText>
          ) : (
            <>
              {/* Addressed to the reader as the one who can fix someone ELSE's mark, not
                  their own — the old copy's "their" broke that halfway through the
                  sentence. No mention of show rate: that's the mechanism, not what a
                  teammate correcting a mistake needs to know. */}
              {canCorrect && (
                <ThemedText themeColor="textSecondary">
                  If someone here forgot to check in, or was marked absent by mistake, you can
                  vouch that they were there.
                </ThemedText>
              )}
              {review.rows.map((row) => (
                <AttendanceRow
                  key={row.player.id}
                  row={row}
                  dayRating={recapDayRating(match, row.player.id)}
                  onOpenProfile={row.player.userId ? () => router.push(`/player/${row.player.userId}` as never) : undefined}
                  disabled={pending}
                  timeZone={match.squad.timezone}
                  onVouch={row.canVouch ? () => setVouchCandidate({ player: row.player, correcting: false }) : undefined}
                  onCorrectArrival={row.player.canCorrectVouchAttendance ? () => setVouchCandidate({ player: row.player, correcting: true }) : undefined}
                  onUndoVouch={row.canUndoVouch ? () => setUndoCandidate({ id: row.player.id, name: row.player.displayName }) : undefined}
                />
              ))}
              {review.unrecorded > 0 && (
                <ThemedText type="caption" themeColor="textSecondary">
                  {review.unrecorded} not recorded.
                </ThemedText>
              )}
              {/* Only once the record is closed. Saying nothing while it is open would leave
                  a reader unable to tell an open review from a shut one. */}
              {!review.isOpen && (
                <ThemedText type="caption" themeColor="textSecondary">This record is final.</ThemedText>
              )}
            </>
          )}
        </Section>
      )}
      {/*
        CV-84. **Gone at full time rather than restated.** This section's whole content used to
        be a pointer back to Recap, above it — which is the duplication the owner reported, in
        its purest form.
      */}
      {!wideWeb && rsvpPanel}
      {!wideWeb && remindPanel}
      {/* Check-in is the next decision after RSVP, not a roster-management action. While the check-in call
          leads the screen it is the one way in — a second "Open check-in" further down was a duplicate (owner). */}
      {!wideWeb && checkInPanel}
      {/* Roles stay *visible* when closed — who brought the ball is a fact about the
          match worth reading afterwards — but stop being claimable, which is the part
          the server refuses. */}
      {!wideWeb && rolesPanel}
      {/*
        CV-84. **The same two people as Recap, tagged `IN`** — an RSVP state that stops
        meaning anything at kickoff. The record of who played is the one worth keeping.
      */}
      {live && rosterSections(match, roster.verified).map((section) => (
        <Section key={section.key} title={section.title}>
          {section.players.map((player) => <RosterRow key={player.id} now={now} player={player} squadRole={player.userId ? squadRoles.get(player.userId) : undefined} blocked={player.userId ? blocked.ids.has(player.userId) : false} disabled={pending}
            onRemove={canRemovePlayer({ status: match.status, isHost: match.viewer.isHost, source: player.source })
              ? () => { void removePlayer(player.id); }
              : undefined} />)}
        </Section>
      ))}
      {roster.pendingGuests.length > 0 && <Section title={`Pending guests · ${roster.pendingGuests.length}`}>{roster.pendingGuests.map((player) => <RosterRow key={player.id} now={now} player={player} blocked={player.userId ? blocked.ids.has(player.userId) : false} disabled={pending}
        onApprove={canApproveGuest(match.status, viewerCanManageGuests(match.viewer), player, {
          maxPlayers: match.maxPlayers,
          confirmed: match.counts.confirmed,
          usesWaitlist: false,
        }) ? () => { void approveGuest(player.id); } : undefined}
        onReject={canRejectGuest(match.status, viewerCanManageGuests(match.viewer), player) ? () => { void rejectGuest(player.id); } : undefined} />)}</Section>}
      <AddPlayerControl
        afterFullTime={match.status === 'completed' || match.status === 'settled'}
        availability={addOffer}
        open={addingPlayer}
        name={newPlayerName}
        disabled={pending}
        members={squadMembers.current.map(member => member.player).filter(member => member.id !== viewerId &&
          !match.players.some(player => player.userId === member.id && (player.attendance === 'present' || player.attendance === 'late')))}
        onAddMember={(userId) => {
          void addPlayer({ userId, ...(match.awaySquad ? { squadId: viewedSide } : {}) }).then(updated => {
            if (updated) { setAddingPlayer(false); setNewPlayerName(''); }
          });
        }}
        onOpen={() => setAddingPlayer(true)}
        onCancel={() => { setAddingPlayer(false); setNewPlayerName(''); }}
        onChangeName={setNewPlayerName}
        onSubmit={() => {
          const name = newPlayerName.trim();
          void addPlayer({ name, ...(match.awaySquad ? { squadId: viewedSide } : {}) }).then(updated => {
            if (updated) { setAddingPlayer(false); setNewPlayerName(''); }
          });
        }}
      />
      {(match.viewer.canMarkNotPlayed || match.viewer.canUndoNotPlayed) && (
        <Section title="Match played status">
          <ActionButton
            label={match.viewer.canUndoNotPlayed ? 'Undo not played' : 'This match didn’t happen'} tone="secondary"
            disabled={pending} onPress={() => setConfirmingNotPlayed(true)} />
        </Section>
      )}
      {(match.viewer.canManageMatch === true || match.notes != null) && (
        <Section title="Match details">
          {match.viewer.canManageMatch === true ? editingDetails ? (
            <>
              {awaySquad === null && <TextInput accessibilityLabel="Match title" value={draftTitle} onChangeText={setDraftTitle} maxLength={60} placeholder="Optional match title" placeholderTextColor={theme.textSecondary} style={[styles.detailInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]} />}
              <TextInput accessibilityLabel="Match notes" value={draftNotes} onChangeText={setDraftNotes} maxLength={500} multiline placeholder="Optional notes" placeholderTextColor={theme.textSecondary} style={[styles.detailInput, styles.detailNotes, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]} />
              <ActionButton label={pending ? 'Saving…' : 'Save details'} disabled={pending} onPress={() => {
                void updateDetails({
                  title: awaySquad === null && draftTitle.trim() !== '' ? draftTitle.trim() : null,
                  notes: draftNotes.trim() === '' ? null : draftNotes.trim(),
                }).then((updated) => { if (updated) setEditingDetails(false); });
              }} />
              <ActionButton label="Cancel edit" tone="secondary" disabled={pending} onPress={() => setEditingDetails(false)} />
            </>
          ) : (
            <>
              {match.notes != null && <ThemedText themeColor="textSecondary">{match.notes}</ThemedText>}
              <ActionButton label={awaySquad === null ? 'Edit title and notes' : 'Edit notes'} tone="secondary" onPress={() => {
                setDraftTitle(match.title ?? '');
                setDraftNotes(match.notes ?? '');
                setEditingDetails(true);
              }} />
            </>
          ) : (
            <ThemedText themeColor="textSecondary">{match.notes}</ThemedText>
          )}
        </Section>
      )}
      {cancelOffer && (
        <Section title="Call it off" style={styles.cancelZone}>
          {confirmingCancel ? (
            <>
              <ThemedText themeColor="warning">{cancelOffer.warning}</ThemedText>
              <ActionButton
                label={pending ? 'Calling it off…' : 'Yes, call it off'}
                tone="dangerSoft"
                disabled={pending}
                onPress={() => { setConfirmingCancel(false); void cancelMatch(); }}
              />
              {/* An explicit way out. The confirmation is a state this screen enters, so it
                  needs a door as well as a trigger — otherwise the only exit is leaving. */}
              <ActionButton label="Keep the match on" tone="secondary" onPress={() => setConfirmingCancel(false)} />
            </>
          ) : (
            <>
              {/*
                Owner copy change 2026-08-24. The old line — "Nobody can be un-cancelled, so this
                asks first" — explained the confirmation dialog rather than the decision, and its
                subject was wrong: nobody is being cancelled, a match is. This states what calling
                it off does to the people expecting to play, which is the thing worth pausing over.
              */}
              <ThemedText themeColor="textSecondary">
                Calling this off tells everyone the match is not happening. It cannot be undone.
              </ThemedText>
              {/*
                **`dangerSoft`, though this tap only opens the confirmation — CV-80 finding 1,
                weight corrected 2026-08-19.** `secondary` is the way out, and this control sits
                two lines from "Keep the ball on", which genuinely is one. Sharing a colour with
                the escape hatch is what made the palette unlearnable, so it still carries the
                intent rather than the mechanism — but calling a match off is not the same loss
                as deleting an account, so it no longer carries `danger`'s full weight either.
              */}
              <ActionButton label="Cancel this match" tone="dangerSoft" onPress={() => setConfirmingCancel(true)} />
            </>
          )}
        </Section>
      )}
      {vouchCandidate && <VouchArrivalPicker key={`${vouchCandidate.player.id}:${vouchCandidate.correcting}`} match={match} player={vouchCandidate.player}
        correcting={vouchCandidate.correcting} busy={pending} error={typeof error === 'string' ? error : error instanceof Error ? error.message : null} onCancel={() => setVouchCandidate(null)}
        onSubmit={input => { void (vouchCandidate.correcting ? correctVouchedArrival(vouchCandidate.player.id, input)
          : vouchForPlayer(vouchCandidate.player.id, input)).then(updated => { if (updated) setVouchCandidate(null); }); }} />}
      {undoCandidate && <AlertDialog title="Undo attendance vouch?" message={`${undoCandidate.name} will be marked absent. You can redo this.`} onDismiss={() => setUndoCandidate(null)} actions={[
        { label: 'Keep vouch', onPress: () => setUndoCandidate(null) },
        { label: 'Undo vouch', emphasis: 'destructive', onPress: () => {
          const candidate = undoCandidate;
          setUndoCandidate(null);
          void undoVouchForPlayer(candidate.id).then(updated => { if (updated) setUndoNotice(candidate); });
        } },
      ]} />}
      {undoNotice && <AlertDialog title="Vouch undone" message={`${undoNotice.name} is marked absent.`} onDismiss={() => setUndoNotice(null)} actions={[
        { label: 'Done', onPress: () => setUndoNotice(null) },
        { label: 'Redo', emphasis: 'preferred', onPress: () => {
          const notice = undoNotice;
          setUndoNotice(null);
          const player = match.players.find(row => row.id === notice.id);
          if (player) setVouchCandidate({ player, correcting: false });
        } },
      ]} />}
      <Section title="Safety">
        <ActionButton label="Report this match" tone="warning" onPress={() => router.push({
          pathname: '/report',
          params: { targetType: 'match', targetId: match.id, label: matchTitle(match) },
        } as never)} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  compactResult: { padding: Spacing.two, gap: Spacing.one },
  mvpResult: { gap: Spacing.one },
  mapsLink: { alignSelf: 'flex-start', paddingVertical: Spacing.one },
  bench: { gap: Spacing.one },
  benchPlayers: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  benchPlayer: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  viewChoiceRow: { flexDirection: 'row', gap: Spacing.two },
  viewChoiceOption: { flex: 1 },
  acceptChoices: { gap: Spacing.two },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  shareCopy: { flex: 1 },
  invitation: { gap: Spacing.one, borderWidth: 1, borderRadius: 12, padding: Spacing.compact },
  acceptedInvitation: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.one },
  invitationActions: { flexDirection: 'row', gap: Spacing.two },
  convert: { gap: Spacing.one },
  convertChoice: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.two },
  heading: { gap: Spacing.two },
  matchup: { gap: Spacing.one, borderWidth: 1, borderRadius: 12, padding: Spacing.compact },
  matchupRecord: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.one },
  viewChoice: { alignItems: 'flex-start', paddingBottom: Spacing.one },
  rejoin: { gap: Spacing.one },
  lineupActions: { gap: Spacing.two },
  // Filled with `backgroundSelected` by its callers, not `backgroundElement`: this card sits
  // *inside* the Lineup panel, and a panel on a panel of the same fill has no edge to read.
  lineupChoice: { gap: Spacing.two, borderWidth: 1, borderRadius: 18, padding: Spacing.three },
  error: { gap: Spacing.two },
  detailInput: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.compact },
  detailNotes: { minHeight: 96, paddingVertical: Spacing.compact, textAlignVertical: 'top' },
  // Only the extra breathing room above it; `Section` owns the gap and the padding now.
  cancelZone: { marginTop: Spacing.four },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  wideRail: { gap: Spacing.three },
});
