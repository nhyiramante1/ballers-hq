import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { SettingsGroup, SettingsRow } from '@/components/account/settings-group';
import { Spacing } from '@/constants/theme';
import { playedOnLabel, statusLabel } from '@/view-models/match';
import { matchTitle, venueNeedsSaying } from '@/view-models/match-title';

/** The match being rated, kept visible beside the people and rating controls. */
export function RateWideContext({ match }: { match: MatchDetail }) {
  return (
    <View style={styles.column} accessibilityLabel="Rating match context">
      <SettingsGroup title="MATCH">
        <SettingsRow title={matchTitle(match)} detail={statusLabel(match.status)} />
        <SettingsRow
          title={venueNeedsSaying(match) ? match.venue.name : 'When'}
          detail={playedOnLabel(match.kickoffAt, match.squad.timezone)}
        />
        <SettingsRow title="Turnout" detail={`${match.counts.confirmed} confirmed`} />
      </SettingsGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
});
