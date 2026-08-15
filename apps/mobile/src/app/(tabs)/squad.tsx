import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerRow } from '@/components/player/player-row';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { sortPlayers, squadSummary } from '@/view-models/player';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * The team sheet.
 *
 * Reliability is the squad screen's subject, but it is carried by *order* rather than
 * by labelled sections. An earlier pass grouped players under headings like
 * "SOMETIMES MISSES · 3"; the owner ruled against it on 2026-08-13. Informationally
 * the two headings were symmetric, socially they were not — "always shows" reads as
 * celebration and "sometimes misses" reads as a callout, permanent, in caps, about
 * real friends who all see this screen.
 *
 * Order is the softer carrier of the same fact: legible to anyone looking for it,
 * invisible to anyone who is not, and there is no line to point at. A heading for the
 * top tier alone was rejected for the same reason — everyone beneath it becomes "the
 * ones who did not make it", which is a callout by omission.
 *
 * The summary line counts who always shows rather than just the headcount, mirroring
 * the confirmed-versus-likely distinction the match screens make. It is where the
 * aggregate now lives, and it names nobody.
 */
export default function SquadScreen() {
  const api = useMatchApi();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSignedOut(false);
    try {
      setPlayers(await api.listPlayers());
    } catch (cause) {
      // Separated from every other failure because retrying it cannot work. CB-21 caught
      // that CV-13 answered this for the profile tab and left this screen offering a
      // control that fails identically forever — the shape that commit argued against.
      if (isSignedOut(cause)) {
        setSignedOut(true);
      } else {
        setError(cause instanceof ApiClientError ? cause.message : 'Could not load the squad.');
      }
    } finally {
      setLoading(false);
    }
  }, [api]);

  // On focus, not on mount — see the note in `profile.tsx`. This tab is still mounted
  // behind the sign-in screen it sent someone to, so a mount effect never runs again and
  // the "Sign in" state persists after they have.
  useFocusEffect(useCallback(() => void load(), [load]));

  const roster = sortPlayers(players);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        CALVIN BALLERS
      </ThemedText>
      <ThemedText type="title">Squad</ThemedText>

      {!loading && !error && !signedOut && (
        <ThemedText themeColor="textSecondary">{squadSummary(players)}</ThemedText>
      )}

      {loading && <ThemedText themeColor="textSecondary">Loading players…</ThemedText>}

      {signedOut && (
        <>
          <ThemedText themeColor="textSecondary">
            The squad is who you have actually played with. Sign in to see it.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}

      {error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {!loading && !error && !signedOut && players.length === 0 && (
        <ThemedText themeColor="textSecondary">
          Nobody has joined yet. Call a ball and the squad builds itself.
        </ThemedText>
      )}

      {roster.length > 0 && (
        <View style={styles.roster}>
          {roster.map((player) => (
            <PlayerRow key={player.id} player={player} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  roster: { gap: Spacing.one, marginTop: Spacing.two },
});
