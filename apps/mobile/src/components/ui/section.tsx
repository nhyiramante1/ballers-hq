import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One job on a screen, drawn as one surface — owner's call 2026-08-26.
 *
 * **The app's long screens were a single flat column.** A heading, some rows, another heading,
 * more rows, all direct children of `Screen` with one gap between them and nothing else. Every
 * section therefore had identical weight, so "your RSVP", "match roles" and "who is verified"
 * read as one continuous run of controls rather than as three separate things — the owner's
 * "the separation between the different things happening on this screen could be better".
 *
 * A panel is the cheapest thing that fixes it: a border and a fill say *these belong together and
 * that does not*, without adding a single word to the screen.
 *
 * **The title is optional and may be `null`** — some sections carry a heading only in certain
 * match states, and passing `null` keeps the panel while dropping the heading rather than
 * forcing the caller to duplicate the whole block.
 *
 * `trailing` sits opposite the title on the heading row, for the controls that belong to a
 * section rather than to the screen (the lineup's Edit, for instance).
 */
export function Section({ title, trailing, style, children }: PropsWithChildren<{
  title?: string | null;
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
}>) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.section,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        style,
      ]}>
      {(title || trailing) && (
        <View style={styles.headingRow}>
          {title ? <ThemedText type="section">{title}</ThemedText> : <View />}
          {trailing}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  // `space-between` with a `<View />` stand-in when there is no title, so a lone trailing control
  // still lands on the right rather than sliding to the left of an empty row.
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
