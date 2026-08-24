import type { PlayerSummary, SquadMember } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { PlayerBadge } from '@/components/player/player-badge';
import { SquadRoleMark, squadRoleLabel } from '@/components/player/squad-role-mark';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showsFoundingBadge } from '@/view-models/founding-member';
import { ratingCopy, showsReliabilityMark, squadShowRateCopy } from '@/view-models/player';

/** A balanced squad tile: identity left, live stats through the middle, actions right. */
export function PlayerRow({ player, squadRole }: { player: PlayerSummary; squadRole?: SquadMember['role'] }) {
  const theme = useTheme();
  const positions = player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set';
  const showRate = squadShowRateCopy(player);
  const showRateValue = showRate.replace(/ show rate$/i, '');
  const roleLabel = squadRoleLabel(squadRole);
  return (
    <View
      style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      accessibilityLabel={`${player.displayName}${roleLabel ? `, ${roleLabel}` : ''}, ${positions}, ${ratingCopy(player)}, ${showRate}`}>
      {/*
        **Top-left corner of the card — owner's placement, 2026-08-24.** It sat in the marks row
        with the role and reliability marks, and the owner moved it here deliberately: those two
        describe a person's standing *right now* and belong together, while the founding mark is a
        fixed fact about when they arrived. A corner seal says that; a third pill in a row of
        status marks reads as another status.

        Sits a little inside the card's top-left rather than overhanging it — owner's correction.
        Overhanging read as a sticker stuck onto the card; inset, it reads as printed on it, and it
        cannot be clipped by a parent that sets `overflow` later.
      */}
      {showsFoundingBadge(player) && (
        <View style={styles.founderCorner} pointerEvents="none">
          <PlayerBadge kind="founder" />
        </View>
      )}
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="roster" />
      <View style={styles.copy}>
        <ThemedText style={styles.name}>{player.displayName}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {positions}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
        </ThemedText>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <ThemedText type="caption" themeColor="textSecondary">Rating</ThemedText>
            <ThemedText type="smallBold">{ratingCopy(player)}</ThemedText>
          </View>
          <View style={styles.stat}>
            <ThemedText type="caption" themeColor="textSecondary">Show rate</ThemedText>
            <ThemedText type="smallBold">{showRateValue}</ThemedText>
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        {/*
          **One marks row, top-aligned — CV-116, owner-reported 2026-08-24.**

          The role mark used to sit inside `nameRow` in the middle column while the reliability
          badge sat here in the right one. **Two columns cannot agree on a vertical position**, and
          a name that wraps to two lines moved one of them and not the other — which is exactly
          what the owner saw: "the manager icon is not on the same vertical position as the always
          there".

          They belong together because they are the same kind of thing: standing beside a name.
          The founding mark joins them for the same reason, and because CV-110 wired it only into
          the profile crest, so it was missing from every roster row until now.
        */}
        <View style={styles.marks}>
          <SquadRoleMark role={squadRole} />
          {showsReliabilityMark(player.badge) && <ReliabilityBadge badge={player.badge} />}
        </View>
        <ActionButton
          label="View profile"
          tone="secondary"
          style={styles.profileButton}
          onPress={() => router.push(`/player/${player.id}` as never)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 132,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.compact,
  },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
  founderCorner: { position: 'absolute', top: 5, left: 5, zIndex: 1 },
  // Centre-aligned so a pill, a round badge and a square-ish mark of different heights share one
  // baseline rather than each sitting where its own box happens to put it.
  marks: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, flexWrap: 'wrap', justifyContent: 'flex-end' },
  name: { fontSize: 18, lineHeight: 22, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.one },
  stat: { flex: 1, minWidth: 0, gap: Spacing.half },
  actions: { minHeight: 96, alignItems: 'flex-end', justifyContent: 'space-between' },
  profileButton: { width: 128, minHeight: 44, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two },
});
