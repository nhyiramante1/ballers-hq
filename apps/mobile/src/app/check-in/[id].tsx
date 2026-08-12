import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { CheckInPanel } from '@/components/match/check-in-panel';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';

const checkInErrors: Partial<Record<ApiClientError['code'], string>> = {
  outside_checkin_window: 'Check-in is not open. It begins 30 minutes before kickoff.',
  outside_checkin_radius: 'You are too far from the venue to check in.',
  already_checked_in: 'You have already checked in for this match.',
};

export default function CheckInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = typeof id === 'string' ? id : '';
  const api = useMatchApi();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<'present' | 'late' | null>(null);

  useEffect(() => {
    let active = true;
    api.getMatch(matchId).then((loaded) => {
      if (!active) return;
      setMatch(loaded);
      setLat(String(loaded.venue.lat));
      setLng(String(loaded.venue.lng));
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiClientError ? cause.message : 'Could not load this match.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [api, matchId]);

  async function submit() {
    if (!match) return;
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError('Enter valid latitude and longitude values.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const previouslyCheckedIn = new Set(match.players.filter((player) => player.checkedInAt !== null).map((player) => player.id));
      const updated = await api.checkIn(matchId, { lat: latitude, lng: longitude, accuracyM: null });
      const checkedIn = updated.players.find((player) => !previouslyCheckedIn.has(player.id) && player.checkedInAt !== null);
      setMatch(updated);
      setResult(checkedIn?.attendance === 'late' ? 'late' : 'present');
    } catch (cause) {
      if (cause instanceof ApiClientError) setError(checkInErrors[cause.code] ?? cause.message);
      else setError('Check-in failed. Try again.');
    } finally {
      setPending(false);
    }
  }

  if (loading) return <Screen><ThemedText>Loading check-in…</ThemedText></Screen>;
  if (!match) return <Screen><ThemedText type="section">Check-in unavailable</ThemedText><ThemedText themeColor="warning">{error}</ThemedText><ActionButton label="Back" onPress={() => router.back()} /></Screen>;
  if (result) return <Screen><ThemedText type="caption" themeColor="primary">CHECKED IN</ThemedText><ThemedText type="title">{result === 'late' ? 'Marked late' : 'You are present'}</ThemedText><ThemedText themeColor="textSecondary">Your attendance at {match.venue.name} has been recorded.</ThemedText><ActionButton label="Back to match" onPress={() => router.back()} /></Screen>;

  return <Screen><ActionButton label="Back" tone="secondary" onPress={() => router.back()} /><CheckInPanel match={match} lat={lat} lng={lng} pending={pending} error={error} onLatChange={setLat} onLngChange={setLng} onSubmit={submit} /></Screen>;
}
