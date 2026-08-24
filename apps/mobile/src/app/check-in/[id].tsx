import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError, type MatchApi } from '@campus-ball/shared/mock';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { CheckInPanel } from '@/components/match/check-in-panel';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { useOgRevealStore } from '@/hooks/use-og-reveal-store';
import type { OgRevealStore } from '@/lib/og-reveal-store';
import { checkInInputFromLocation, checkInVerificationNotice } from '@/view-models/check-in-location';
import { ogRevealedAt, shouldShowOgRevealPopup } from '@/view-models/og-reveal';

const checkInErrors: Partial<Record<ApiClientError['code'], string>> = {
  outside_checkin_window: 'Check-in is not open. It begins 30 minutes before kickoff.',
  outside_checkin_radius: 'You are too far from the venue to check in.',
  checkin_location_inaccurate: 'Your location is not precise enough yet. Move into an open area and try again.',
  already_checked_in: 'You have already checked in for this match.',
};

/**
 * New brief, 2026-08-24. Fetches the viewer's own profile after a successful check-in and,
 * if the server says this check-in just revealed the OG badge, marks it shown and pushes the
 * celebration screen.
 *
 * **Inert today, by construction, not by a flag.** `ogRevealedAt` reads a field
 * (`ogBadgeRevealedAt`) the contract does not carry yet — see `view-models/og-reveal.ts` —
 * so `shouldShowOgRevealPopup` returns `false` for every real profile until that amendment
 * ships. Nothing here needs to change when it does.
 */
async function revealOgBadgeIfEarned(api: MatchApi, store: OgRevealStore): Promise<void> {
  try {
    const profile = await api.me();
    const lastShown = await store.read();
    if (!shouldShowOgRevealPopup(profile, lastShown)) return;
    const revealedAt = ogRevealedAt(profile);
    if (revealedAt) await store.write(revealedAt);
    router.push('/og-badge-reveal' as never);
  } catch {
    // Never worth interrupting a successful check-in over. Worst case the popup is missed
    // once; the badge itself is unaffected, since it is read from the server on every visit
    // to wherever CV-110 eventually wires it in.
  }
}

export default function CheckInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = typeof id === 'string' ? id : '';
  const api = useMatchApi();
  const ogRevealStore = useOgRevealStore();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [result, setResult] = useState<'present' | 'late' | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.getMatch(matchId).then((loaded) => {
      if (active) setMatch(loaded);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiClientError ? cause.message : 'Could not load this match.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [api, matchId]);

  async function submit() {
    if (!match) return;
    setPending(true);
    setError(null);
    setPermissionDenied(false);
    try {
      if (!await Location.hasServicesEnabledAsync()) {
        setError('Turn on Location Services to check in.');
        return;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setPermissionDenied(true);
        setError('Location permission is required to verify that you are at the venue.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const measured = checkInInputFromLocation(position.coords, match.venue.checkinRadiusM);
      if (!measured.ok) {
        setError(measured.reason === 'not_precise_enough'
          ? 'Your location is not precise enough yet. Move into an open area and try again.'
          : 'Your location could not be read. Try again.');
        return;
      }

      const previouslyCheckedIn = new Set(
        match.players.filter((player) => player.checkedInAt !== null).map((player) => player.id),
      );
      const updated = await api.checkIn(matchId, measured.input);
      const checkedIn = updated.players.find(
        (player) => !previouslyCheckedIn.has(player.id) && player.checkedInAt !== null,
      );
      setMatch(updated);
      // Read off the response, which is the only place this field is ever present.
      setVerificationNotice(checkInVerificationNotice(updated.checkInVerificationSkipped));
      setResult(checkedIn?.attendance === 'late' ? 'late' : 'present');
      // Best-effort and never awaited into `finally` — a slow or failed profile fetch must
      // never hold up "You are present", which is the thing that actually matters here.
      void revealOgBadgeIfEarned(api, ogRevealStore);
    } catch (cause) {
      if (cause instanceof ApiClientError) setError(checkInErrors[cause.code] ?? cause.message);
      else setError('Check-in failed. Try again.');
    } finally {
      setPending(false);
    }
  }

  if (loading) return <Screen><ThemedText>Loading check-in…</ThemedText></Screen>;
  if (!match) return <Screen><ThemedText type="section">Check-in unavailable</ThemedText><ThemedText themeColor="warning">{error}</ThemedText><ActionButton label="Back" tone="secondary" onPress={() => router.back()} /></Screen>;
  if (result) return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">CHECKED IN</ThemedText>
      <ThemedText type="title">{result === 'late' ? 'Marked late' : 'You are present'}</ThemedText>
      <ThemedText themeColor="textSecondary">Your attendance at {match.venue.name} has been recorded.</ThemedText>
      {/* CN-A1. Only when the geofence did not actually run — see checkInVerificationNotice. */}
      {verificationNotice !== null && <ThemedText themeColor="warning">{verificationNotice}</ThemedText>}
      <ActionButton label="Back to match" tone="secondary" onPress={() => router.back()} />
    </Screen>
  );

  return (
    <Screen>
      <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
      <CheckInPanel
        match={match}
        pending={pending}
        error={error}
        permissionDenied={permissionDenied}
        onOpenSettings={() => { void Linking.openSettings(); }}
        onSubmit={submit}
      />
    </Screen>
  );
}
