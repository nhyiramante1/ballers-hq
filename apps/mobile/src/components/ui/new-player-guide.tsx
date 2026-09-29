import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { NEW_PLAYER_GUIDE, type GuideDrawing } from '@/view-models/new-player-guide';

/**
 * Four small drawings, one idea each, for somebody who has not played yet. Drawn with views rather
 * than images so they follow the theme and ship as a live update.
 */
export function NewPlayerGuide() {
  const theme = useTheme();
  return (
    <View style={styles.guide}>
      <ThemedText type="label" themeColor="textSecondary">NEW HERE?</ThemedText>
      {NEW_PLAYER_GUIDE.map((card) => (
        <View
          key={card.drawing}
          accessible
          accessibilityLabel={`${card.title}. ${card.body}`}
          style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.drawing, { backgroundColor: theme.background, borderColor: theme.border }]}>
            <Drawing kind={card.drawing} />
          </View>
          <ThemedText type="smallBold">{card.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{card.body}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function Drawing({ kind }: { kind: GuideDrawing }) {
  const theme = useTheme();
  if (kind === 'rsvp') {
    // The answer turning into a place, rather than the three buttons the match screen already shows
    // (owner, 2026-09-28: three pills in a grey card was not a good use of the space).
    return (
      <View style={styles.row}>
        <View style={[styles.pill, { borderColor: theme.primary }]}>
          <ThemedText type="smallBold" themeColor="primary">In if it locks</ThemedText>
        </View>
        <ThemedText type="smallBold" themeColor="textSecondary">→</ThemedText>
        <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={16} tintColor={theme.primary} />
        <ThemedText type="smallBold" themeColor="textSecondary">→</ThemedText>
        <View style={[styles.pill, { backgroundColor: theme.primary, borderColor: theme.primary }]}>
          <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>✓ You’re in</ThemedText>
        </View>
      </View>
    );
  }
  if (kind === 'lock') {
    return (
      <View style={styles.lock}>
        <View style={styles.segments}>
          {Array.from({ length: 10 }, (_, index) => (
            <View key={index} style={[styles.segment, { backgroundColor: theme.primary }]} />
          ))}
        </View>
        <View style={styles.row}>
          <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={16} tintColor={theme.primary} />
          <ThemedText type="smallBold" themeColor="primary">10 / 10 · Match locked</ThemedText>
        </View>
      </View>
    );
  }
  if (kind === 'teams') {
    // Keeper, back line, front line — the away side mirrored so both keepers sit at their own goal.
    const side = (colour: string, mirrored: boolean) => (
      <View style={styles.side}>
        {(mirrored ? [2, 3, 1] : [1, 3, 2]).map((count, row) => (
          <View key={row} style={styles.dotColumn}>
            {Array.from({ length: count }, (_, index) => (
              <View key={index} style={[styles.dot, { backgroundColor: colour }]} />
            ))}
          </View>
        ))}
      </View>
    );
    return (
      <View style={[styles.pitch, { borderColor: theme.primary }]}>
        {side(theme.primary, false)}
        <View style={[styles.halfway, { backgroundColor: theme.primary }]} />
        {side(theme.textSecondary, true)}
      </View>
    );
  }
  return (
    <View style={styles.after}>
      <ThemedText type="section" themeColor="primary" style={styles.stars}>★★★★★</ThemedText>
      <View style={[styles.chip, { borderColor: theme.primary }]}>
        <ThemedText type="smallBold" themeColor="primary">94% show rate</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  guide: { gap: Spacing.compact },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.one },
  drawing: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.two,
    marginBottom: Spacing.one,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, flexWrap: 'wrap', justifyContent: 'center' },
  pill: { borderWidth: 1.5, borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
  lock: { alignItems: 'center', gap: Spacing.one },
  segments: { flexDirection: 'row', gap: 3 },
  segment: { width: 18, height: 10, borderRadius: 3 },
  pitch: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: Radius.sm,
    width: 200,
    height: 64,
    paddingHorizontal: Spacing.two,
  },
  side: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  dotColumn: { gap: 5, alignItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  halfway: { width: 1.5, alignSelf: 'stretch', opacity: 0.6 },
  after: { alignItems: 'center', gap: Spacing.one },
  stars: { letterSpacing: 4 },
  chip: { borderWidth: 1.5, borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
});
