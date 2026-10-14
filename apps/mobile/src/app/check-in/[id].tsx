import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { ApiClientError, type MatchApi } from '@campus-ball/shared/mock';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { CheckInPanel } from '@/components/match/check-in-panel';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { useOgRevealStore } from '@/hooks/use-og-reveal-store';
import type { OgRevealStore } from '@/lib/og-reveal-store';
import { checkInInputFromLocation, checkInVerificationNotice } from '@/view-models/check-in-location';
import { isInsideCheckInRadius } from '@/view-models/automatic-check-in';
import { ogRevealedAt, shouldShowOgRevealPopup } from '@/view-models/og-reveal';

const checkInErrors: Partial<Record<ApiClientError['code'], string>> = {
  outside_checkin_window: 'Check-in is not open. It begins 30 minutes before kickoff.',
  outside_checkin_radius: 'You are too far from the venue to check in.',
  checkin_location_inaccurate: 'Your location is not precise enough yet. Move into an open area and try again.',
  already_checked_in: 'You have already checked in for this match.',
};

/**
 * Compares the viewer's profile from immediately before check-in with the server result
 * fetched immediately after it. Only that same-account hidden-to-visible transition may
 * announce the badge; a badge that was already visible is never reconstructed from local
 * storage state.
 */
async function revealOgBadgeIfEarned(
  api: MatchApi,
  store: OgRevealStore,
  beforeCheckIn: MyProfile | null,
): Promise<void> {
  try {
    const profile = await api.me();
    const lastShown = await store.read(profile.id);
    if (!shouldShowOgRevealPopup(beforeCheckIn, profile, lastShown)) return;
    const revealedAt = ogRevealedAt(profile);
    if (revealedAt) await store.write(profile.id, revealedAt);
    router.push('/og-badge-reveal' as never);
  } catch {
    // Never worth interrupting a successful check-in over. Worst case the popup is missed
    // once; the badge itself is unaffected, since it is read from the server on every visit
    // to wherever CV-110 eventually wires it in.
  }
}

export default function CheckInScreen() {
  const { id, start, action } = useLocalSearchParams<{ id: string; start?: string; action?: string }>();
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

  /**
   * **One tap from the check-in call.** Home and the match screen send `?start=1` from a button that
   * already says "I'm here", so asking again here would be the second tap the owner wants gone. Once,
   * and only for a match that loaded; a failure shows here with the retry button as before.
   */
  const autoStarted = useRef(false);
  useEffect(() => {
    if ((start !== '1' && action !== '1') || !match || autoStarted.current) return;
    if (match.viewer.hasCheckedIn) return;
    autoStarted.current = true;
    void submit(action === '1' ? 'existing-permission' : 'request-permission');
    // `submit` reads the loaded match; it is started once, when that match first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, match, start]);

  async function submit(permissionMode: 'request-permission' | 'existing-permission' = 'request-permission') {
    if (!match) return;
    setPending(true);
    setError(null);
    setPermissionDenied(false);
    try {
      if (!await Location.hasServicesEnabledAsync()) {
        setError('Turn on Location Services to check in.');
        return;
      }
      const permission = permissionMode === 'existing-permission'
        ? await Location.getForegroundPermissionsAsync()
        : await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setPermissionDenied(true);
        setError(permissionMode === 'existing-permission'
          ? 'Location access is not available, so the notification could not check you in. Allow it below and try again.'
          : 'Location permission is required to verify that you are at the venue.');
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
      if (permissionMode === 'existing-permission' && !isInsideCheckInRadius(position.coords, match.venue)) {
        setError(`You are outside ${match.venue.name}’s check-in area.`);
        return;
      }

      const previouslyCheckedIn = new Set(
        match.players.filter((player) => player.checkedInAt !== null).map((player) => player.id),
      );
      // The popup is about a transition caused by this check-in. Without the before value, an
      // account whose badge was already visible is indistinguishable from a newly revealed one.
      const profileBeforeCheckIn = await api.me().catch(() => null);
      const updated = await api.checkIn(matchId, measured.input);
      const checkedIn = updated.players.find(
        (player) => !previouslyCheckedIn.has(player.id) && player.checkedInAt !== null,
      );
      setMatch(updated);
      // Read off the response, which is the only place this field is ever present.
      setVerificationNotice(checkInVerificationNotice(updated.checkInVerificationSkipped));
      setResult(checkedIn?.attendance === 'late' ? 'late' : 'present');
      // The post-check-in fetch is best-effort and not awaited into `finally`; the successful
      // attendance result remains authoritative even if reveal evidence cannot be completed.
      void revealOgBadgeIfEarned(api, ogRevealStore, profileBeforeCheckIn);
    } catch (cause) {
      if (cause instanceof ApiClientError) setError(checkInErrors[cause.code] ?? cause.message);
      else setError('Check-in failed. Try again.');
    } finally {
      setPending(false);
    }
  }

  if (loading) return <Screen placeholder><ThemedText>Loading check-in…</ThemedText></Screen>;
  if (!match) return <Screen><ThemedText type="section">Check-in unavailable</ThemedText><ThemedText themeColor="warning">{error}</ThemedText><BackButton /></Screen>;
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
      <BackButton />
      <CheckInPanel
        match={match}
        pending={pending}
        error={error}
        permissionDenied={permissionDenied}
        onOpenSettings={() => { void Linking.openSettings(); }}
        onSubmit={() => submit()}
      />
    </Screen>
  );
}
