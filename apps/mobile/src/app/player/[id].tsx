import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RatingCrest } from '@/components/player/rating-crest';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { badgeLabel, punctualityCopy, showRateCopy } from '@/view-models/player';

/**
 * Somebody else's player card — CV-82.
 *
 * **`/api/players/[id]` has been live the whole time and nothing called it.** `routes.player()`
 * was declared in the contract, the server route existed, and there was no client method, no
 * screen, and no control — a declared path with no caller, which is the class §12's reachability
 * rule exists for.
 *
 * **The same facts the Profile tab shows about you, and nothing more.** Rating, position, show
 * rate, punctuality, matches played. No account controls, no theme toggle, no sign-out: those are
 * yours and this is somebody else's. The shared parts come from the same view-model functions the
 * Profile tab uses, so a squadmate's card cannot drift from your own.
 *
 * **`showRateCopy` gets `matchesPlayed` here too — CV-73.** Below three matches it states the
 * record rather than a percentage, because a prior presented as a measurement is no more honest
 * about a squadmate than it was about the owner.
 */
export default function PlayerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useMatchApi();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await api.getPlayer(id);
        if (!cancelled) setPlayer(loaded);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof ApiClientError ? caught.message : 'Could not load that player.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id]);

  if (loading) {
    return <Screen><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;
  }

  if (!player) {
    return (
      <Screen>
        <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
        <ThemedText themeColor="warning">{error ?? 'Could not load that player.'}</ThemedText>
      </Screen>
    );
  }

  const positions = player.positions.length > 0
    ? player.positions.join(' · ').toUpperCase()
    : 'NO POSITION SET';

  /**
   * **The name line carries the shirt number, because that is where a team sheet puts it.**
   * `jerseyNo` is nullable and a missing number is not worth a placeholder — an absent number
   * reads as "not set", where "NO NUMBER" would read as a field somebody failed to fill in.
   */
  const nameLine = player.jerseyNo === null
    ? player.displayName
    : `${player.displayName} #${player.jerseyNo}`;

  return (
    <Screen>
      <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
      <ThemedText type="caption" themeColor="primary">PLAYER CARD</ThemedText>

      <View style={styles.identity}>
        <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} />
        <View>
          <ThemedText type="title">{nameLine}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">{positions}</ThemedText>
        </View>
      </View>

      <RatingCrest player={player} />
      <ThemedText themeColor="textSecondary">{badgeLabel(player.badge)}</ThemedText>

      <View style={styles.stats}>
        <StatTile label="Turning up" value={showRateCopy(player.showRate, player.matchesPlayed)} />
        <StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} />
        <StatTile label="Matches played" value={String(player.matchesPlayed)} />
      </View>

      {/*
        **Snapchat, because it is how this squad actually reaches each other** — the owner asked
        for it on the external card by name.

        **Rendered only when set**, like the shirt number: a labelled empty row advertises a gap
        rather than reporting one. And **this is the field CV-57 nulls on deletion**, so a
        tombstone shows nothing here rather than a handle belonging to somebody who left.
      */}
      {player.snapHandle !== null && (
        <StatTile label="Snapchat" value={player.snapHandle} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stats: { gap: Spacing.one },
});
