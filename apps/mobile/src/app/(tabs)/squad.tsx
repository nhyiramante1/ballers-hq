import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerRow } from '@/components/player/player-row';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { groupPlayersByBadge, squadSummary } from '@/view-models/player';

/**
 * The team sheet.
 *
 * Reliability is the squad screen's actual subject — it is how you judge whether a
 * count of ten means ten. As a trailing chip on every row it read as decoration, so it
 * is now the structure of the list: grouped by tier, most dependable first.
 *
 * The summary line counts who always shows rather than just the headcount, mirroring
 * the confirmed-versus-likely distinction the match screens make. Empty tiers are
 * dropped so a squad with nobody flaky does not advertise the absence.
 */
export default function SquadScreen() {
  const api = useMatchApi();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlayers(await api.listPlayers());
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not load the squad.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  const groups = groupPlayersByBadge(players);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        CALVIN BALLERS
      </ThemedText>
      <ThemedText type="title">Squad</ThemedText>

      {!loading && !error && (
        <ThemedText themeColor="textSecondary">{squadSummary(players)}</ThemedText>
      )}

      {loading && <ThemedText themeColor="textSecondary">Loading players…</ThemedText>}

      {error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {!loading && !error && players.length === 0 && (
        <ThemedText themeColor="textSecondary">
          Nobody has joined yet. Call a ball and the squad builds itself.
        </ThemedText>
      )}

      {groups.map((group) => (
        <View key={group.badge} style={styles.group}>
          <ThemedText type="label" themeColor="textSecondary">
            {group.label.toUpperCase()} · {group.players.length}
          </ThemedText>
          {group.players.map((player) => (
            // Badge suppressed: the group heading above already states it.
            <PlayerRow key={player.id} player={player} showBadge={false} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.one, marginTop: Spacing.two },
});
