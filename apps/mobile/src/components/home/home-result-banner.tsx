import type { MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import { HomeResultArtwork } from '@/components/home/home-result-artwork';
import { ResultCardPoster, ShareResultButton } from '@/components/match/result-card-share';
import { MatchRatingCard } from '@/components/rating/match-rating-card';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { canCallNextFromResult, resultCardVersion, resultHeadline, resultPending, resultScore } from '@/view-models/home-result-banner';

export function HomeResultBanner({
  match,
  compact = false,
  actions = false,
  posterWidth = 92,
  timeline,
  showRatingCard = true,
}: {
  match: MatchSummary;
  compact?: boolean;
  actions?: boolean;
  /** The thumbnail's width in the strip; wide web's empty Home has room for a readable card. */
  posterWidth?: number;
  /** Finished-match timeline belongs below its artwork, outside the match-open target. */
  timeline?: ReactNode;
  /** Home promotes an unrated card to the action area, without repeating it here. */
  showRatingCard?: boolean;
}) {
  const theme = useTheme();
  const open = () => router.push(`/match/${match.id}` as never);

  if (compact) {
    return (
      <View testID="home-result-banner" style={styles.full}>
        {showRatingCard && <MatchRatingCard match={match} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open last result, ${resultHeadline(match)}, ${resultScore(match)}`}
          onPress={open}
          style={({ pressed }) => [
            styles.strip,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <ResultCardPoster slug={match.slug} version={resultCardVersion(match)} style={[styles.stripPoster, { width: posterWidth }]} />
          <View style={styles.stripCopy}>
            <ThemedText type="caption" themeColor="primary">LAST TIME</ThemedText>
            <ThemedText type={posterWidth > 160 ? 'section' : 'smallBold'}>{resultHeadline(match)}</ThemedText>
            <View style={styles.scoreRow}>
              <ThemedText type={posterWidth > 160 ? 'title' : 'section'}>{resultScore(match)}</ThemedText>
              {resultPending(match) && (
                <View style={styles.pendingTag}>
                  <ThemedText type="caption" style={styles.pendingText}>PENDING</ThemedText>
                </View>
              )}
            </View>
          </View>
        </Pressable>
        {timeline}
        {actions && <ResultActions match={match} />}
      </View>
    );
  }

  return (
    <View testID="home-result-banner" style={styles.full}>
      {showRatingCard && <MatchRatingCard match={match} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Open last match" onPress={open}>
        <HomeResultArtwork match={match} />
      </Pressable>
      {timeline}
      <ResultActions match={match} />
    </View>
  );
}

function ResultActions({ match }: { match: MatchSummary }) {
  return (
    <>
      <ShareResultButton slug={match.slug} ratingsOpen={match.status === 'completed'} version={match.resultCardVersion} />
      {canCallNextFromResult(match) && (
        <ActionButton label="Call next one" tone="secondary" onPress={() => router.push('/create' as never)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  full: { gap: Spacing.two },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.two,
  },
  stripPoster: { width: 92, flexShrink: 0, borderRadius: Radius.md },
  stripCopy: { flex: 1, minWidth: 0, gap: Spacing.half },
  pressed: { opacity: 0.82 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // Muted yellow, small: a quiet status beside the score, not part of it (owner, 2026-10-14).
  pendingTag: { borderRadius: Radius.pill, paddingHorizontal: Spacing.one, paddingVertical: 2, backgroundColor: 'rgba(181, 159, 98, 0.12)' },
  pendingText: { color: '#b59f62', letterSpacing: 1.5 },
});
