import type { Squad, SquadVenue } from '@campus-ball/shared/contract';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { SquadPitchesContent } from '@/components/squad/squad-pitches';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';

export default function SquadPitchesScreen() {
  const { squadId } = useLocalSearchParams<{ squadId?: string }>();
  const api = useMatchApi();
  const wide = useWideWebLayout();
  const generation = useRef(0);
  const [squad, setSquad] = useState<Squad | null>(null);
  const [venues, setVenues] = useState<SquadVenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<SquadVenue | null>(null);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true); setError(null); setConfirming(null); setBusy(false);
    try {
      if (!squadId) throw new Error('Choose a squad to view its pitches.');
      const [mine, rows] = await Promise.all([api.listMySquads(), api.listSquadVenues(squadId)]);
      if (request !== generation.current) return;
      const selected = mine.find(row => row.id === squadId && !row.isArchived);
      if (!selected) throw new Error('Join this squad to view its pitches.');
      setSquad(selected); setVenues(rows);
    } catch (cause) {
      if (request !== generation.current) return;
      setSquad(null); setVenues([]);
      setError(cause instanceof Error ? cause.message : 'Pitches could not be loaded. Try again.');
    } finally { if (request === generation.current) setLoading(false); }
  }, [api, squadId]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  async function remove() {
    if (!squadId || !confirming || busy) return;
    const venue = confirming;
    const request = generation.current;
    setConfirming(null); setBusy(true); setError(null);
    try { const rows = await api.removeSquadVenue(squadId, venue.id); if (request === generation.current) setVenues(rows); }
    catch (cause) { if (request === generation.current) setError(cause instanceof Error ? cause.message : 'The pitch could not be removed. Try again.'); }
    finally { if (request === generation.current) setBusy(false); }
  }
  return <Screen wideLayout pinnedHeader={<BackButton />} placeholder={loading}>
    {loading ? <ThemedText>Loading pitches...</ThemedText> : <>
      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
      {squad ? <SquadPitchesContent squadName={squad.name} venues={venues} wide={wide} busy={busy} confirming={confirming}
        onAdd={() => router.push(`/venue/new?squadId=${encodeURIComponent(squad.id)}` as never)}
        onRemove={setConfirming} onConfirm={() => { void remove(); }} onCancel={() => setConfirming(null)} />
        : <ActionButton label="Try again" onPress={() => { void load(); }} />}
    </>}
  </Screen>;
}
