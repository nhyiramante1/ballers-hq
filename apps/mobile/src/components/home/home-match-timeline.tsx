import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { homeMatchTimeline, type MatchTimelineStep } from '@/view-models/home-match-timeline';
import { matchTitle } from '@/view-models/match-title';

function TimelineStep({ label, detail, state }: MatchTimelineStep) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${state === 'current' ? 'current stage' : state}, ${detail}`} style={styles.step}>
      <View style={[styles.dot, { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        state === 'done' && { backgroundColor: theme.primary, borderColor: theme.primary },
        state === 'current' && { borderColor: theme.primary, borderWidth: 3 },
        state === 'missed' && { borderColor: theme.textSecondary }]}>
        <ThemedText style={[styles.symbol, { color: state === 'done' ? theme.onPrimary : theme.textSecondary }]}>{state === 'done' ? '✓' : state === 'missed' ? '×' : ''}</ThemedText>
      </View>
      <ThemedText type="caption" themeColor={state === 'upcoming' || state === 'unavailable' ? 'textSecondary' : undefined} style={styles.label}>{label}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.detail}>{detail}</ThemedText>
    </View>
  );
}

export function HomeMatchTimeline({ match, now, showMatch = false }: { match: MatchDetail; now: Date; showMatch?: boolean }) {
  const theme = useTheme();
  return (
    <View testID={`match-timeline-${match.id}`} style={[styles.timeline, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="caption" themeColor="primary">MATCH TIMELINE</ThemedText>
      {showMatch && <ThemedText type="smallBold">{matchTitle(match)}</ThemedText>}
      {match.status === 'cancelled' && <ThemedText type="small" themeColor="textSecondary">Match called off</ThemedText>}
      <View style={styles.track}>
        <View style={[styles.line, { backgroundColor: theme.border }]} />
        {homeMatchTimeline(match, now).map(step => <TimelineStep key={step.label} {...step} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  timeline: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  track: { position: 'relative', flexDirection: 'row', alignItems: 'flex-start' },
  line: { position: 'absolute', top: 10, left: '10%', right: '10%', height: 2 },
  step: { flex: 1, minWidth: 0, alignItems: 'center', gap: Spacing.half, paddingHorizontal: 2 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  symbol: { fontSize: 13, lineHeight: 16, fontWeight: '800' },
  label: { fontSize: 10, lineHeight: 14, textAlign: 'center', flexShrink: 1 },
  detail: { fontSize: 11, lineHeight: 15, textAlign: 'center', flexShrink: 1 },
});
