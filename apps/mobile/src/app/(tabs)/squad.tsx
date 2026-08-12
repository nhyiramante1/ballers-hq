import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';

import { PlayerRow } from '@/components/player/player-row';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { sortPlayers } from '@/view-models/player';

export default function SquadScreen() {
  const api = useMatchApi();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlayers(sortPlayers(await api.listPlayers()));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not load the squad.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  return <Screen><ThemedText type="caption" themeColor="primary">CALVIN BALLERS</ThemedText><ThemedText type="title">Squad</ThemedText>{loading && <ThemedText themeColor="textSecondary">Loading players…</ThemedText>}{error && <><ThemedText themeColor="warning">{error}</ThemedText><ActionButton label="Try again" onPress={load} /></>}{!loading && !error && players.length === 0 && <ThemedText themeColor="textSecondary">No players yet.</ThemedText>}{players.map((player) => <PlayerRow key={player.id} player={player} />)}</Screen>;
}
