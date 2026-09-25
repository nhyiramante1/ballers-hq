import { SymbolView } from 'expo-symbols';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ActionButtonIcon } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const CHEVRON: ActionButtonIcon = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' };

/**
 * **A titled card of rows — the account page redesign, owner 2026-09-25.**
 *
 * The page had grown one oversized card per setting, each with a caption *and* a heading saying the
 * same thing twice, and five full-width buttons for links. Grouping answers "where is that setting"
 * by what it is about, and a row per setting lets the page be read down one edge. Rows are divided
 * by a hairline rather than each owning a border, so a group reads as one thing.
 */
export function SettingsGroup({ title, footnote, children }: {
  title: string;
  footnote?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.title}>{title}</ThemedText>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: theme.divider }]} />}
            {row}
          </Fragment>
        ))}
      </View>
      {footnote && <ThemedText type="small" themeColor="textSecondary" style={styles.title}>{footnote}</ThemedText>}
    </View>
  );
}

/**
 * One setting. `trailing` is the control (a switch, the theme toggle); `onPress` makes the whole row
 * the target and adds a chevron, for rows that go somewhere; `children` render under the text, for a
 * choice that needs more room than a trailing control has.
 */
export function SettingsRow({ title, detail, trailing, onPress, accessibilityRole = 'button', accessibilityLabel, children }: {
  title: string;
  detail?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityRole?: 'button' | 'link';
  accessibilityLabel?: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const body = (
    <>
      <View style={styles.line}>
        <View style={styles.copy}>
          <ThemedText>{title}</ThemedText>
          {detail && <ThemedText type="small" themeColor="textSecondary">{detail}</ThemedText>}
        </View>
        {trailing}
        {onPress && <SymbolView name={CHEVRON} size={14} weight="semibold" tintColor={theme.textSecondary} />}
      </View>
      {children}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundSelected }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.one },
  // Inset to line up with the text inside the card rather than with its border.
  title: { paddingHorizontal: Spacing.two },
  card: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.two },
  row: { minHeight: MinTouchTarget + Spacing.one, justifyContent: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, paddingVertical: Spacing.compact },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
});
