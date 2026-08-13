import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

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
import { countdownLabel, separateRoster } from '@/view-models/match';

export default function MatchDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const matchId = typeof params.id === 'string' ? params.id : '';
  const { match, viewerId, loading, pending, error, refresh, setRsvp, claimRole, releaseRole } = useMatch(matchId);

  if (loading) return <Screen><ThemedText>Loading match…</ThemedText></Screen>;
  if (!match) return <Screen><ThemedText type="section">Match unavailable</ThemedText><ThemedText themeColor="textSecondary">{error?.message ?? 'This match could not be found.'}</ThemedText><ActionButton label="Back home" onPress={() => router.replace('/')} /></Screen>;

  const roster = separateRoster(match.players);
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
      <View style={styles.heading}><ThemedText type="title">{match.venue.name}</ThemedText><ThemedText themeColor="textSecondary">{countdownLabel(match.kickoffAt)}</ThemedText></View>
      {canShareMatch(match.status) && <ShareMatchButton match={match} />}
      {match.notes && <ThemedText>{match.notes}</ThemedText>}
      {error && <View style={styles.error}><ThemedText type="label" themeColor="warning">{error.code}</ThemedText><ThemedText>{error.message}</ThemedText><ActionButton label="Reload" tone="secondary" onPress={refresh} /></View>}
      <ThemedText type="section">Your RSVP</ThemedText>
      <RsvpControl value={match.viewer.rsvp} disabled={pending} onChange={setRsvp} />
      <ThemedText type="section">Match roles</ThemedText>
      {match.roles.map((role) => <RoleRow key={role.kind} role={role} viewerId={viewerId} disabled={pending} onClaim={() => claimRole({ kind: role.kind })} onRelease={() => releaseRole({ kind: role.kind })} />)}
      <ThemedText type="section">Verified squad · {roster.verified.length}</ThemedText>
      {roster.verified.map((player) => <RosterRow key={player.id} player={player} />)}
      {roster.pendingGuests.length > 0 && <><ThemedText type="section">Pending guests · {roster.pendingGuests.length}</ThemedText>{roster.pendingGuests.map((player) => <RosterRow key={player.id} player={player} />)}</>}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.two },
  error: { gap: Spacing.two },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
