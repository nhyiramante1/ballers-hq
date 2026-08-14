import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingParts } from '@/view-models/player';

/**
 * Who you are and what you are rated, given equal billing.
 *
 * The rating got its scale from CV-2, for a reason that still holds: it sat in a tile
 * identical to "Matches", so the number the entire rating engine exists to produce carried
 * the same weight as a headcount. That is unchanged — this is still 64pt scoreboard type.
 *
 * What changed is that CN-9 dropped an avatar into the middle of that row at the default
 * 40pt, which is a placement rather than a composition: two things that identify a player
 * competing at very different weights, with the face wedged between the number and the
 * text annotating it.
 *
 * **Now the two primary objects share the top row at the card's outer edges, and the name
 * takes the full width beneath them.** The face leads because that is how a person is
 * recognised; the number anchors the opposite end at the scale it already had. Neither
 * shrinks for the other, and the name no longer competes with either for the middle.
 *
 * Threading all three across one row was tried first and measured: it leaves 142pt for the
 * name, and the real squad needs 146 to 175, so every ordinary two-word name wrapped. That
 * is arithmetic rather than taste — 311pt of content width minus 72 and 64 leaves 175 even
 * with no gaps — which is why the row was split instead of the gaps being shaved.
 *
 * `provisional` stays visually attached to the number rather than becoming a separate
 * stat, because it qualifies *this* number — a provisional 81 and a settled 81 are not the
 * same claim.
 */
export function RatingCrest({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  const { value, qualifier } = ratingParts(player);

  const positions =
    player.positions.length > 0
      ? player.positions.join(' · ').toUpperCase()
      : 'NO POSITION SET';

  return (
    <View
      accessibilityLabel={
        value === null
          ? `${player.displayName}, rating hidden`
          : `${player.displayName}, rating ${value}${qualifier ? `, ${qualifier}` : ''}`
      }
      style={[
        styles.crest,
        { borderColor: theme.border, backgroundColor: theme.backgroundElement },
      ]}
    >
      <View style={styles.headline}>
        <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="lg" />

        <View style={styles.numberColumn}>
          {/* The placeholder keeps the number's type rather than dropping to `section`.
              At a smaller size the column collapses, and every card in a list would shift
              depending on whether that player happens to have a rating yet — the absence
              would be doing more visual work than the value. */}
          <ThemedText
            type="scoreboard"
            themeColor={value === null ? 'textSecondary' : 'text'}
            style={styles.number}
          >
            {value ?? '—'}
          </ThemedText>
          {qualifier && (
            <ThemedText type="caption" themeColor="textSecondary">
              {qualifier.toUpperCase()}
            </ThemedText>
          )}
        </View>
      </View>

      <View style={styles.identity}>
        <ThemedText type="section">{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {positions}
          {player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
        </ThemedText>
        {player.snapHandle && (
          // `small`, not `caption`: caption uppercases, and a Snap handle is an
          // identifier someone chose, not a label. Rendering it as @MARCUSH is both
          // shouty and wrong.
          <ThemedText type="small" themeColor="textSecondary">
            @{player.snapHandle}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  crest: {
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  // The two primary objects share a row; the name gets the full width beneath them.
  //
  // They cannot all three sit on one row, and the arithmetic is what decided it rather
  // than taste. At 375 the card has 311pt of content width; a 72pt avatar and the 64pt
  // rating leave 175pt even with no gaps at all, and measured against the real type,
  // "Marcus Hale" needs 146, "Danny Okafor" 164 and "Isaac Lindqvist" 175. Squeezing the
  // name between them wrapped every ordinary two-word name onto a second line — not an
  // edge case with a long name, the common case with a short one.
  // Pushed apart to the card's two edges first, which put 174pt of nothing between them —
  // a hole in the middle of the card is not better use of the space than the crowding it
  // replaced. Adjacent, they read as one emblem, which is what this component is named
  // for, and the leftover width falls at the trailing edge where it reads as margin.
  headline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  // Left-aligned with the avatar it sits beside, so the digits start where the face ends
  // rather than drifting with the width of "PROVISIONAL" underneath them.
  numberColumn: { alignItems: 'flex-start', gap: Spacing.one },
  // Tabular so a 79 and an 81 occupy the same width and the card does not shift.
  //
  // No lineHeight here. The scoreboard primitive already sets 68 for its 64pt font,
  // deliberately; overriding it to 64 clipped the digits. A screen quietly defeating a
  // considered value in a shared primitive is the same shape of bug CN-4 fixed.
  number: { fontVariant: ['tabular-nums'] },
  identity: { gap: Spacing.one },
});
