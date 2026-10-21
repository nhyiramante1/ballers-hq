import type { MatchSummary } from '@campus-ball/shared/contract';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import {
  notifyAutomaticCheckInCompleted,
  subscribeToAutomaticCheckInScan,
} from '@/lib/automatic-check-in-events';
import { notifyFocusedMatch } from '@/lib/match-notification-events';
import { checkInInputFromLocation } from '@/view-models/check-in-location';
import {
  automaticCheckInCandidate,
  createAutomaticCheckInLedger,
  isInsideCheckInRadius,
  performAutomaticArrival,
} from '@/view-models/automatic-check-in';

/**
 * Foreground-only convenience check-in. It never requests permission and never owns check-in
 * policy: the existing endpoint still verifies membership, time, accuracy, distance and lateness.
 */
export function AutomaticCheckInRuntime() {
  const api = useMatchApi();
  const theme = useTheme();
  const ledger = useRef(createAutomaticCheckInLedger());
  const scanning = useRef(false);
  const appState = useRef(AppState.currentState);
  const hasOpened = useRef(AppState.currentState === 'active');
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const scan = useCallback(async () => {
    if (Platform.OS === 'web' || AppState.currentState !== 'active' || scanning.current) return;
    scanning.current = true;
    try {
      const matches = await api.listMatches();
      const candidates = matches.filter((match) => automaticCheckInCandidate(match, new Date()));
      const claimed = candidates.filter((match) => ledger.current.claim(match.id));
      if (claimed.length === 0 || !await Location.hasServicesEnabledAsync()) return;

      // Read status only. The automatic path must never create a permission prompt.
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) return;
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const profile = await api.me();

      for (const match of claimed) {
        if (AppState.currentState !== 'active') return;
        if (!isInsideCheckInRadius(position.coords, match.venue)) continue;
        const measured = checkInInputFromLocation(position.coords, match.venue.checkinRadiusM);
        if (!measured.ok) continue;
        try {
          const result = await performAutomaticArrival(profile, {
            checkIn: () => api.checkIn(match.id, measured.input),
            nudge: () => Notifications.scheduleNotificationAsync({
              content: { title: 'Claim your OG badge',
                body: `You're at ${match.venue.name}. Tap to check in and claim your OG badge.`,
                data: { url: `/check-in/${match.id}`, kind: 'og_check_in' } }, trigger: null,
            }),
          });
          if (result === 'nudged') continue;
          setAnnouncement(`You’re checked in at ${match.venue.name}`);
          notifyFocusedMatch(match.slug);
          notifyAutomaticCheckInCompleted();
        } catch {
          // A changed window, membership, or server geofence is a quiet no-op here. The normal
          // check-in card remains the explicit path and will show the endpoint's exact reason.
        }
      }
    } catch {
      // Opening the app must not produce a new error surface when location or the network fails.
    } finally {
      scanning.current = false;
    }
  }, [api]);

  useEffect(() => {
    if (hasOpened.current) void scan();
    const unsubscribeScan = subscribeToAutomaticCheckInScan(() => { void scan(); });
    const subscription = AppState.addEventListener('change', (next) => {
      const opening = !hasOpened.current && next === 'active';
      const reopening = hasOpened.current && appState.current !== 'active' && next === 'active';
      appState.current = next;
      if (!opening && !reopening) return;
      if (reopening) ledger.current.beginAppOpen();
      hasOpened.current = true;
      void scan();
    });
    return () => {
      unsubscribeScan();
      subscription.remove();
    };
  }, [scan]);

  useEffect(() => {
    if (!announcement) return;
    const timer = setTimeout(() => setAnnouncement(null), 6_000);
    return () => clearTimeout(timer);
  }, [announcement]);

  if (!announcement) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: theme.backgroundElement, borderColor: theme.primary }]}>
      <ThemedText type="smallBold" themeColor="primary">{announcement}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    zIndex: 200,
    top: 58,
    left: Spacing.three,
    right: Spacing.three,
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.compact,
  },
});
