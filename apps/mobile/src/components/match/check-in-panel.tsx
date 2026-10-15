import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';
import { matchTitle, venueNeedsSaying } from '@/view-models/match-title';

/** One production action: measure the device and ask the server to verify the venue radius. */
export function CheckInPanel({
  match,
  pending,
  error,
  permissionDenied,
  onOpenSettings,
  onSubmit,
}: {
  match: MatchDetail;
  pending: boolean;
  error: string | null;
  permissionDenied: boolean;
  onOpenSettings: () => void;
  onSubmit: () => void;
}) {
  return (
    <View style={styles.panel}>
      <View style={styles.heading}>
        <ThemedText type="caption" themeColor="primary">CHECK IN</ThemedText>
        <ThemedText type="title">{matchTitle(match)}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {match.venue.area} · within {match.venue.checkinRadiusM} m
        </ThemedText>
      </View>

      <ThemedText themeColor="textSecondary">
        Opens 30 minutes before kickoff and stays open until 20 minutes after the scheduled end - arriving late still
        counts as turning up.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Your location is checked only when you tap below.
      </ThemedText>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}

      {permissionDenied ? (
        // Once permission is denied, retrying the same request cannot repair the state.
        // Give the green to the only action that can: opening system settings.
        <ActionButton label="Open Settings" onPress={onOpenSettings} />
      ) : (
        <ActionButton
          label={pending ? 'Finding your location…' : "I'm here"}
          disabled={pending}
          onPress={onSubmit}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.three },
  heading: { gap: Spacing.one },
});
