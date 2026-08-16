import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddPlayerControl } from '@/components/match/add-player-control';
import { RoleRow } from '@/components/match/role-row';
import { RosterRow } from '@/components/match/roster-row';
import { RsvpControl } from '@/components/match/rsvp-control';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { CountStrip } from '@/components/ui/count-strip';
import { Screen } from '@/components/ui/screen';
import { StatusPill } from '@/components/ui/status-pill';
import { Spacing } from '@/constants/theme';
import { useMatch } from '@/hooks/use-match';
import { canShareMatch } from '@/lib/share-match';
import { loadFailureMessage } from '@/view-models/load-failure';
import { addPlayerAvailability, canRemovePlayer } from '@campus-ball/shared/match-rules';
import { acceptsActions, canApproveGuest, cancelAvailability, closedCopy, countdownLabel, dropOutNotice, hostHandoffCandidates, separateRoster } from '@/view-models/match';

export default function MatchDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const matchId = typeof params.id === 'string' ? params.id : '';
  const { match, viewerId, loading, pending, error, refresh, setRsvp, transferHost, claimRole, releaseRole, cancelMatch, approveGuest, addPlayer, removePlayer } = useMatch(matchId);
  // Held here rather than in RsvpControl so that control stays a pure function of props —
  // the mobile test project has no renderer. Declared above the early returns; it is a hook.
  const [handingOff, setHandingOff] = useState(false);
  // Cancelling is the one action here that cannot be undone and that changes the evening
  // for people who are not holding this phone, so it is confirmed. Deliberately unlike
  // sign-out, which CV-18 ships without a confirmation precisely because it is reversible.
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  // Owned here rather than in AddPlayerControl for the reason the hand-off state is:
  // that control stays a pure function of props, because the mobile test project has
  // no renderer at all (CN-15) and props are the only thing a test can reason about.
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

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
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (loading) return <Screen><ThemedText>Loading match…</ThemedText></Screen>;
  if (!match) return <Screen><ThemedText type="section">Match unavailable</ThemedText><ThemedText themeColor="textSecondary">{loadFailureMessage(error, 'This match could not be found.')}</ThemedText><ActionButton label="Back home" onPress={() => router.replace('/')} /></Screen>;

  const roster = separateRoster(match.players);
  const dropOutTerms = dropOutNotice(match, now);
  const open = acceptsActions(match.status);
  // `counts.confirmed` includes the host, and the rule uses that to avoid writing
  // "all 1 confirmed players" when nobody else has answered yet.
  const cancelOffer = cancelAvailability(match.status, match.viewer.isHost, match.counts.confirmed);
  // Bound to `decideAddPlayer` by a test in `apps/web`, not transcribed from it — mobile
  // cannot import the server, which is exactly the gap CV-33 and CV-34 both fell through.
  const addOffer = addPlayerAvailability({
    status: match.status,
    isHost: match.viewer.isHost,
    maxPlayers: match.maxPlayers,
    confirmed: match.counts.confirmed,
  });
  const pinnedHeader = (
    <>
      <View style={styles.pinnedRow}>
        <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
        <StatusPill status={match.status} />
      </View>
      <CountStrip counts={match.counts} />
    </>
  );
  return (
    <Screen pinnedHeader={pinnedHeader}>
      <View style={styles.heading}><ThemedText type="title">{match.venue.name}</ThemedText><ThemedText themeColor="textSecondary">{countdownLabel(match.kickoffAt, now)}</ThemedText></View>
      {canShareMatch(match.status) && <ShareMatchButton match={match} />}
      {match.notes && <ThemedText>{match.notes}</ThemedText>}
      {error !== null && <View style={styles.error}><ThemedText>{loadFailureMessage(error, 'Could not load this match.')}</ThemedText><ActionButton label="Reload" tone="secondary" onPress={refresh} /></View>}
      <ThemedText type="section">Your RSVP</ThemedText>
      {dropOutTerms && <ThemedText themeColor={dropOutTerms.tone === 'warning' ? 'warning' : 'textSecondary'}>{dropOutTerms.text}</ThemedText>}
      {/* The controls below are hidden rather than disabled once the server stops
          accepting them. A disabled button still says "this is a thing you could do";
          a sentence saying what happened is the honest replacement, and it is the same
          state the server would have answered with anyway. */}
      {!open && <ThemedText themeColor="textSecondary">{closedCopy(match.status)}</ThemedText>}
      {open && <RsvpControl
        value={match.viewer.rsvp}
        disabled={pending}
        onChange={setRsvp}
        host={match.viewer.isHost ? {
          choosing: handingOff,
          candidates: hostHandoffCandidates(match, viewerId),
          onStart: () => setHandingOff(true),
          onCancel: () => setHandingOff(false),
          // One call, not two: the transfer endpoint writes the host's `out` RSVP and
          // passes the ball in the same transaction, so there is no window in which the
          // host has left a match they still own.
          onHandOff: (nomineeId) => { setHandingOff(false); void transferHost({ nomineeId }); },
        } : null}
      />}
      <ThemedText type="section">Match roles</ThemedText>
      {/* Roles stay *visible* when closed — who brought the ball is a fact about the
          match worth reading afterwards — but stop being claimable, which is the part
          the server refuses. */}
      {match.roles.map((role) => <RoleRow key={role.kind} role={role} viewerId={viewerId} disabled={pending || !open} onClaim={() => claimRole({ kind: role.kind })} onRelease={() => releaseRole({ kind: role.kind })} />)}
      <ThemedText type="section">Verified squad · {roster.verified.length}</ThemedText>
      {roster.verified.map((player) => <RosterRow key={player.id} player={player} disabled={pending}
        onRemove={canRemovePlayer({ status: match.status, isHost: match.viewer.isHost, source: player.source })
          ? () => { void removePlayer(player.id); }
          : undefined} />)}
      {roster.pendingGuests.length > 0 && <><ThemedText type="section">Pending guests · {roster.pendingGuests.length}</ThemedText>{roster.pendingGuests.map((player) => <RosterRow key={player.id} player={player} disabled={pending}
        onApprove={canApproveGuest(match.status, match.viewer.isHost, player, { maxPlayers: match.maxPlayers, confirmed: match.counts.confirmed }) ? () => { void approveGuest(player.id); } : undefined} />)}</>}
      <AddPlayerControl
        availability={addOffer}
        open={addingPlayer}
        name={newPlayerName}
        disabled={pending}
        onOpen={() => setAddingPlayer(true)}
        onCancel={() => { setAddingPlayer(false); setNewPlayerName(''); }}
        onChangeName={setNewPlayerName}
        onSubmit={() => {
          const name = newPlayerName.trim();
          setAddingPlayer(false);
          setNewPlayerName('');
          void addPlayer({ name });
        }}
      />
      <ThemedText type="section">Check-in</ThemedText>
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
      {cancelOffer && (
        <View style={styles.cancelZone}>
          <ThemedText type="section">Call it off</ThemedText>
          {confirmingCancel ? (
            <>
              <ThemedText themeColor="warning">{cancelOffer.warning}</ThemedText>
              <ActionButton
                label={pending ? 'Calling it off…' : 'Yes, call it off'}
                tone="warning"
                disabled={pending}
                onPress={() => { setConfirmingCancel(false); void cancelMatch(); }}
              />
              {/* An explicit way out. The confirmation is a state this screen enters, so it
                  needs a door as well as a trigger — otherwise the only exit is leaving. */}
              <ActionButton label="Keep the ball on" tone="secondary" onPress={() => setConfirmingCancel(false)} />
            </>
          ) : (
            <>
              <ThemedText themeColor="textSecondary">
                Nobody can be un-cancelled, so this asks first.
              </ThemedText>
              <ActionButton label="Cancel this ball" tone="secondary" onPress={() => setConfirmingCancel(true)} />
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.two },
  error: { gap: Spacing.two },
  cancelZone: { gap: Spacing.two, marginTop: Spacing.four },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
