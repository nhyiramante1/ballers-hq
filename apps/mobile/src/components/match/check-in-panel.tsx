import type { MatchDetail } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One screen, one action.
 *
 * The coordinate fields are a development affordance standing in for device location
 * (brief 1.9b defers `expo-location`), so they no longer sit at the same weight as the
 * thing the player came here to do. They are collapsed behind a disclosure and labelled
 * as dev-only — visible when needed, not competing with the button.
 *
 * The radius is stated in metres from `venue.checkinRadiusM` rather than assumed: the
 * seeded venues use 120/120/220, and hardcoding 250 would quietly mislead at Grandville.
 */
export function CheckInPanel({
  match,
  lat,
  lng,
  pending,
  error,
  onLatChange,
  onLngChange,
  onSubmit,
}: {
  match: MatchDetail;
  lat: string;
  lng: string;
  pending: boolean;
  error: string | null;
  onLatChange: (value: string) => void;
  onLngChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const theme = useTheme();
  const [showCoordinates, setShowCoordinates] = useState(false);
  const inputStyle = [
    styles.input,
    { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
  ];

  return (
    <View style={styles.panel}>
      <View style={styles.heading}>
        <ThemedText type="caption" themeColor="primary">
          CHECK IN
        </ThemedText>
        <ThemedText type="title">{match.venue.name}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {match.venue.area} · within {match.venue.checkinRadiusM} m
        </ThemedText>
      </View>

      <ThemedText themeColor="textSecondary">
        Opens 30 minutes before kickoff and stays open for the whole match — arriving
        late still counts as turning up.
      </ThemedText>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}

      <ActionButton
        label={pending ? 'Checking in…' : "I'm here"}
        disabled={pending}
        onPress={onSubmit}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showCoordinates }}
        onPress={() => setShowCoordinates((open) => !open)}
        style={styles.disclosure}
      >
        <ThemedText type="caption" themeColor="textSecondary">
          {showCoordinates ? 'Hide' : 'Set'} coordinates manually (dev)
        </ThemedText>
      </Pressable>

      {showCoordinates && (
        <View style={styles.coordinates}>
          <View style={styles.field}>
            <ThemedText type="label">Latitude</ThemedText>
            <TextInput
              accessibilityLabel="Latitude"
              keyboardType="numbers-and-punctuation"
              value={lat}
              onChangeText={onLatChange}
              style={inputStyle}
            />
          </View>
          <View style={styles.field}>
            <ThemedText type="label">Longitude</ThemedText>
            <TextInput
              accessibilityLabel="Longitude"
              keyboardType="numbers-and-punctuation"
              value={lng}
              onChangeText={onLngChange}
              style={inputStyle}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.three },
  heading: { gap: Spacing.one },
  // Dev-only, but it was the smallest target in the app at 23pt.
  disclosure: { minHeight: MinTouchTarget, justifyContent: 'center' },
  coordinates: { flexDirection: 'row', gap: Spacing.two },
  field: { flex: 1, gap: Spacing.one },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
  },
});
