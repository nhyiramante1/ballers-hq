import type { AppMode, MyProfile } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SettingsGroup, SettingsRow } from '@/components/account/settings-group';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';
import { modeName, modeSwitchCopy, showsModeSwitch } from '@/view-models/app-mode-switch';
import { showRateCopy } from '@/view-models/player';

/**
 * The wide Profile rail. These controls are intentionally passed in from the owning screen:
 * mode switching mutates that screen's loaded profile, so the rail cannot grow a second copy of
 * the request or its error handling. Below the wide boundary `Screen` omits this whole subtree.
 */
export function ProfileWideContext({
  profile,
  mode,
  modeDisabled,
  modeSaving,
  showAccount,
  showReliability,
  showTour,
  onSwitchMode,
}: {
  profile: MyProfile;
  mode: AppMode;
  modeDisabled: boolean;
  modeSaving: boolean;
  showAccount: boolean;
  showReliability: boolean;
  showTour: boolean;
  onSwitchMode: (target: AppMode) => void;
}) {
  const copy = modeSwitchCopy(mode);

  return (
    <View style={styles.column} accessibilityLabel="Profile context">
      <SettingsGroup title="ACCOUNT">
        {showAccount && <SettingsRow title="Account" onPress={() => router.push('/account')} />}
        <SettingsRow title="Send feedback" onPress={() => router.push('/feedback')} />
        {showTour && (
          <SettingsRow
            title="Show me around"
            accessibilityLabel="Replay the feature walkthrough"
            onPress={() => router.push('/tour?replay=1' as never)}
          />
        )}
      </SettingsGroup>

      {showsModeSwitch(profile) && (
        <SettingsGroup title="MODE">
          <SettingsRow title={`${modeName(mode)} mode`} detail={copy.current}>
            <ThemedText type="small" themeColor="textSecondary">{copy.goesQuiet}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{copy.keeps}</ThemedText>
            <ActionButton
              label={modeSaving ? 'Switching.' : copy.label}
              tone="secondary"
              disabled={modeDisabled}
              onPress={() => onSwitchMode(copy.target)}
            />
          </SettingsRow>
        </SettingsGroup>
      )}

      {showReliability && (
        <SettingsGroup title="RELIABILITY">
          <SettingsRow
            title="Turning up"
            detail={showRateCopy(profile.showRate, profile.matchesPlayed)}
            trailing={<ReliabilityBadge badge={profile.badge} />}
          />
          <SettingsRow title="MVP awards" detail={String(profile.mvpAwards ?? 0)} />
        </SettingsGroup>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
});
