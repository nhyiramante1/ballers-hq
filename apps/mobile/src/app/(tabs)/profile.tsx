import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RatingCrest } from '@/components/player/rating-crest';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { badgeLabel, punctualityCopy, showRateCopy } from '@/view-models/player';

/**
 * The player card.
 *
 * One dominant object — the rating — with everything else annotating it. Previously the
 * rating sat in a tile identical to "Matches", so the screen had four equal things and
 * therefore no subject.
 *
 * Reliability is deliberately *not* a rating-like number. It is the trait the whole
 * product turns on, but framing it as a score invites reading it as a grade; the badge
 * plus a plain sentence keeps it as football banter rather than a performance review,
 * which DESIGN_DIRECTION calls for explicitly.
 */
export default function ProfileScreen() {
  const api = useMatchApi();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlayer(await api.me());
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not load your profile.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        PLAYER CARD
      </ThemedText>

      {loading && <ThemedText themeColor="textSecondary">Loading profile…</ThemedText>}

      {error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {player && (
        <>
          <RatingCrest player={player} />

          <View style={styles.reliability}>
            <ReliabilityBadge badge={player.badge} />
            <ThemedText themeColor="textSecondary">{badgeLabel(player.badge)}</ThemedText>
          </View>

          <View style={styles.stats}>
            <StatTile label="Turning up" value={showRateCopy(player.showRate)} />
            <StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} />
            <StatTile label="Matches played" value={String(player.matchesPlayed)} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  reliability: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
