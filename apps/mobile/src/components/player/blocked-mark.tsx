import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const ACCESSIBILITY_LABEL = 'You blocked this player';

/**
 * The mark on someone you have blocked — CV-165.
 *
 * **A pill, not a `PlayerBadge`, and the distinction is that file's own argument.** `PlayerBadge`
 * exists for marks describing *who a person is* — when they joined, a job they hold — and it
 * reasons explicitly that such a mark "must not wear a status colour, or it reads as a state the
 * app is reporting rather than something a person has". This is the opposite kind of thing: it is
 * a state the app is reporting, it is about the viewer's own action, and it says nothing about
 * the person wearing it. Borrowing the badge primitive would have made a block look like a
 * property of them. So it follows `StatusPill` instead, which is where this app already puts
 * "here is a state".
 *
 * **Amber rather than red.** `DESIGN_DIRECTION.md` gives red to danger, cancellation and
 * destructive actions, and amber to risk or incompleteness. A block you chose is neither a danger
 * nor a destruction; it is a relationship in a deliberately incomplete state, and one you can
 * undo from the profile this row links to.
 *
 * **The word is there because the colour cannot carry it.** The same document: *do not use colour
 * alone to communicate locked, at-risk, cancelled, missing, late.* A bare amber dot beside a name
 * would be unreadable to anyone who does not already know the convention, and this mark exists
 * precisely to explain something otherwise inexplicable — why a person is listed but invites to
 * them go nowhere.
 *
 * **Only ever rendered for the viewer who owns the block.** See `useBlockedIds` for why that is
 * structural rather than a rule this component could break.
 */
export function BlockedMark() {
  const theme = useTheme();

  return (
    <View
      accessibilityLabel={ACCESSIBILITY_LABEL}
      style={[styles.pill, { borderColor: theme.warning, backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="caption" style={{ color: theme.warning }}>
        Blocked
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.one,
  },
});
