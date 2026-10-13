import type { PlayerSummary, SquadMember } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { BlockedMark } from '@/components/player/blocked-mark';
import { PlayerBadge } from '@/components/player/player-badge';
import { SquadRoleMark, squadRoleLabel } from '@/components/player/squad-role-mark';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showsFoundingBadge } from '@/view-models/founding-member';
import { ratingCopy, showsReliabilityMark, squadShowRateCopy } from '@/view-models/player';

/** A balanced squad tile: identity left, live stats through the middle, actions right. */
/** The nickname the row shows beside the name, or null when it is unset or just repeats the name. */
export function shownNickname(player: Pick<PlayerSummary, 'displayName' | 'nickname'>): string | null {
  const nickname = player.nickname?.trim();
  if (!nickname || nickname.toLowerCase() === player.displayName.trim().toLowerCase()) return null;
  return nickname;
}

export function PlayerRow({
  player,
  squadRole,
  /**
   * **CV-165.** Whether the viewer has blocked this player. Passed in rather than read here: the
   * block set is one request per screen, and a row that fetched it would issue one per player.
   */
  blocked = false,
  onPing,
  pinging = false,
  pingDisabled = false,
}: {
  player: PlayerSummary;
  squadRole?: SquadMember['role'];
  blocked?: boolean;
  onPing?: () => void;
  pinging?: boolean;
  pingDisabled?: boolean;
}) {
  const theme = useTheme();
  const positions = player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set';
  const showRate = squadShowRateCopy(player);
  const showRateValue = showRate.replace(/ show rate$/i, '');
  const roleLabel = squadRoleLabel(squadRole);
  const mvpCopy = (player.mvpAwards ?? 0) > 0
    ? `${player.mvpAwards} ${player.mvpAwards === 1 ? 'MVP' : 'MVPs'}`
    : null;
  /**
   * **The block state is spoken here rather than left to `BlockedMark`'s own label — CV-165.**
   * This row sets an `accessibilityLabel` on its container, which collapses the card into one
   * accessibility element and drops every child label with it — so the mark would be visible and
   * silent. It reads directly after the name for the same reason it is drawn first: it changes
   * how the rest of the card should be understood.
   */
  const label = `${player.displayName}${blocked ? ', blocked' : ''}${roleLabel ? `, ${roleLabel}` : ''}, ${positions}, ${ratingCopy(player)}, ${showRate}${mvpCopy ? `, ${mvpCopy}` : ''}`;
  return (
    <View
      style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      accessibilityLabel={label}>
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
          {shownNickname(player) === null ? '' : `“${shownNickname(player)}” · `}{positions}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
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
          {mvpCopy && (
            <View style={styles.stat}>
              <ThemedText type="caption" themeColor="textSecondary">MVPs</ThemedText>
              <ThemedText type="smallBold">{player.mvpAwards}</ThemedText>
            </View>
          )}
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
        {/*
          **The blocked mark joins this row rather than starting a second one — CV-165.** CV-116's
          finding was that two columns cannot agree on a vertical position, and the fix was to put
          everything that sits beside a name into one top-aligned row. A block state is one more
          such thing, so it goes here; a mark placed anywhere else would reintroduce exactly the
          misalignment the owner reported.

          **First in the row, before the standing marks.** It changes what the whole card means —
          why the person is listed but cannot be invited — and reading that after the reliability
          badge would be reading the details before the headline.
        */}
        <View style={styles.marks}>
          {blocked && <BlockedMark />}
          <SquadRoleMark role={squadRole} />
          {showsReliabilityMark(player.badge) && <ReliabilityBadge badge={player.badge} />}
        </View>
        {onPing && (
          <ActionButton
            label={pinging ? 'Pinging…' : pingDisabled ? 'Pinged' : 'Ping'}
            disabled={pinging || pingDisabled}
            style={styles.profileButton}
            onPress={onPing}
          />
        )}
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
