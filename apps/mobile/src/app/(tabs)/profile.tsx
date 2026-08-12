import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ProfileHeader } from '@/components/player/profile-header';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { punctualityCopy, ratingCopy, showRateCopy } from '@/view-models/player';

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

  return <Screen><ThemedText type="caption" themeColor="primary">PLAYER CARD</ThemedText>{loading && <ThemedText themeColor="textSecondary">Loading profile…</ThemedText>}{error && <><ThemedText themeColor="warning">{error}</ThemedText><ActionButton label="Try again" onPress={load} /></>}{player && <><ProfileHeader player={player} /><View style={styles.stats}><StatTile label="Rating" value={ratingCopy(player)} /><StatTile label="Reliability" value={showRateCopy(player.showRate)} /><StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} /><StatTile label="Matches" value={String(player.matchesPlayed)} /></View></>}</Screen>;
}

const styles = StyleSheet.create({ stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two } });
