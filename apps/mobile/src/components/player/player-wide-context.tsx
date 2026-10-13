import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { SettingsGroup, SettingsRow } from '@/components/account/settings-group';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';
import { socialPlatformLabel } from '@/view-models/social-platform';
import { badgeLabel, punctualityCopy, showRateCopy } from '@/view-models/player';

/** Facts that support the player card without competing with its jersey and rating. */
export function PlayerWideContext({ player }: { player: PlayerSummary }) {
  return (
    <View style={styles.column} accessibilityLabel="Player context">
      <SettingsGroup title="RECORD">
        <SettingsRow
          title="Reliability"
          detail={badgeLabel(player.badge)}
          trailing={<ReliabilityBadge badge={player.badge} />}
        />
        <SettingsRow title="Turning up" detail={showRateCopy(player.showRate, player.matchesPlayed)} />
        <SettingsRow title="Timing" detail={punctualityCopy(player.punctualityMinutes)} />
        <SettingsRow title="Matches played" detail={String(player.matchesPlayed)} />
        <SettingsRow title="MVP awards" detail={String(player.mvpAwards ?? 0)} />
      </SettingsGroup>

      {player.snapHandle !== null && (
        <SettingsGroup title="CONTACT">
          <SettingsRow title={socialPlatformLabel(player.socialPlatform)} detail={player.snapHandle} />
        </SettingsGroup>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
});
