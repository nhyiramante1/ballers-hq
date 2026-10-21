import type { MatchDetail, Squad, Venue } from '@campus-ball/shared/contract';
import { canChangeMatchVenue } from '@campus-ball/shared/match-rules';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Screen } from '@/components/ui/screen';
import { BackButton } from '@/components/ui/back-button';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { VenueList } from '@/components/create/venue-list';
import { useMatchApi } from '@/hooks/use-match-api';
import { takeCreatedVenue } from '@/lib/created-venue';
import { canAddPitch } from '@/view-models/venues';

export default function ChangeLocationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useMatchApi();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const focusGeneration = useRef(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    focusGeneration.current += 1;
    const created = takeCreatedVenue();
    setLoading(true); setError(null); setSaving(false);
    void Promise.all([api.getMatch(id), api.listVenues(), api.listMySquads()]).then(([detail, list, mine]) => {
      if (!active) return;
      setMatch(detail); setVenues(list); setSquads(mine);
      setSelected(current => created?.id ?? current ?? detail.venue.id);
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load venues.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; focusGeneration.current += 1; };
  }, [api, id, attempt]));
  const allowed = match?.viewer.canManageMatch === true && canChangeMatchVenue(match);
  const pitchSquad = squads.find(squad => canAddPitch(squad) &&
    (squad.id === match?.squad.id || squad.id === match?.awaySquad?.id));
  const save = async () => {
    if (!allowed || !selected || saving || selected === match?.venue.id) return;
    const generation = focusGeneration.current;
    setSaving(true); setError(null);
    try { await api.updateMatchVenue(id, { venueId: selected }); if (generation === focusGeneration.current) router.back(); }
    catch (cause) { if (generation === focusGeneration.current) setError(cause instanceof Error ? cause.message : 'Location could not be changed. Try again.'); }
    finally { if (generation === focusGeneration.current) setSaving(false); }
  };
  return <Screen pinnedHeader={<BackButton />}>
    <ThemedText type="section" accessibilityRole="header">Change location</ThemedText>
    <ThemedText themeColor="textSecondary">Sends an update to players who answered In, Maybe, coming late or waitlist, using their notification settings.</ThemedText>
    {loading ? <ThemedText>Loading venues…</ThemedText> : allowed ? <>
      <ThemedText type="small" themeColor="textSecondary">Currently at {match.venue.name}</ThemedText>
      <VenueList venues={venues} isSelected={venue => venue.id === selected}
        onToggle={venue => { if (!saving) setSelected(venue.id); }}
        onAddPitch={!saving && pitchSquad ? () => router.push(`/venue/new?squadId=${pitchSquad.id}` as never) : undefined} />
      <ActionButton label={saving ? 'Changing location…' : 'Change location and notify players'}
        disabled={saving || selected === null || selected === match.venue.id} onPress={() => { void save(); }} />
    </> : !error && <ThemedText>Location can only be changed by a match controller before full time.</ThemedText>}
    {error && <>
      <ThemedText themeColor="warning">{error}</ThemedText>
      {!match && <ActionButton label="Try again" onPress={() => setAttempt(value => value + 1)} />}
    </>}
  </Screen>;
}
