import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import {
  STAR_CHOICES,
  canRateMatch,
  rateableTeammates,
  ratingsAlreadyGiven,
  ratingStoredNotice,
  starRefusal,
} from '@/view-models/rating';

const BACK = <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />;

/**
 * Rate the people you played with — CV-37's screen half, and the first surface a rating has.
 *
 * The engine, the tables, `canRate`, the write path, the route and the scheduled reveal all
 * merged before this existed, so a rating could be stored and revealed and there was no way to
 * give one. This is that way.
 *
 * **Reachable because Recent exists.** `settled` and `completed` were both filtered off home, and
 * home is the only list surface either app has — so before CV-52 this screen would have shipped
 * with no route to it. That is the order those two were built in and the reason.
 *
 * ## What this screen refuses to imply
 *
 * **CB-36: ratings may almost never move.** `MIN_RATERS_TO_APPLY` is 2 on anonymity grounds and
 * rating is optional, so one person's rating changes no number at all. The copy therefore says a
 * rating was *recorded* and never that anything moved — the owner's decision to store ratings
 * even when a lone rater cannot apply them is what makes that honest rather than evasive. **A
 * screen that promised movement would be lying on most matches.**
 *
 * **Nothing is shown back.** No running average, no other people's stars, no indication of who
 * else has rated. `MIN_RATERS_TO_APPLY = 2` exists so a rating cannot be attributed, and a
 * progress indicator would leak exactly what that threshold protects.
 */
export default function RateMatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useMatchApi();
  const theme = useTheme();
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [viewerUserId, setViewerUserId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [loaded, me] = await Promise.all([api.getMatch(id), api.me()]);
        if (cancelled) return;
        setDetail(loaded);
        /**
         * **CV-85. Seeded from the server, which is the whole fix.** This was local state only,
         * so leaving the screen and returning showed nothing and the owner reasonably concluded
         * a rating had been lost. It had saved; nothing could ask what it was.
         */
        setSaved(ratingsAlreadyGiven(loaded));
        setViewerUserId(me.id);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof ApiClientError ? caught.message : 'Could not load the match.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id]);

  /**
   * One rating per tap, sent immediately rather than collected behind a Save.
   *
   * The server's unique `(match, rater, ratee)` means a second tap on the same player replaces
   * the first rather than adding one — a correction before the reveal is still one rating. So
   * there is nothing for a Save button to batch, and a batch would only add a state in which
   * somebody has rated on screen and not in the database.
   */
  const rate = useCallback(async (playerId: string, stars: number) => {
    const refusal = starRefusal(stars);
    if (refusal) { setError(refusal); return; }
    setPending(playerId);
    setError(null);
    try {
      await api.ratePlayer(id, playerId, { stars });
      setSaved((current) => ({ ...current, [playerId]: stars }));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not save that rating.');
    } finally {
      setPending(null);
    }
  }, [api, id]);

  if (loading) {
    return <Screen pinnedHeader={BACK}><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;
  }

  if (!detail) {
    return (
      <Screen pinnedHeader={BACK}>
        <ThemedText themeColor="warning">{error ?? 'Could not load the match.'}</ThemedText>
      </Screen>
    );
  }

  /**
   * The window is the server's answer, not a date comparison here. `viewer.canRate` already
   * accounts for the window being open and for the viewer having checked in, and re-deriving
   * either would be a second copy that can disagree with the refusal the server would send.
   */
  if (!canRateMatch(detail)) {
    return (
      <Screen pinnedHeader={BACK}>
        <ThemedText type="title">Ratings are closed</ThemedText>
        <ThemedText themeColor="textSecondary">
          You can rate the people you played with for a day after the final whistle, and only if
          you checked in.
        </ThemedText>
      </Screen>
    );
  }

  const teammates = rateableTeammates(detail, viewerUserId);

  return (
    <Screen pinnedHeader={BACK}>
      <ThemedText type="caption" themeColor="primary">RATE</ThemedText>
      <ThemedText type="title">Today's ratings</ThemedText>
      <ThemedText themeColor="textSecondary">{ratingStoredNotice()}</ThemedText>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}

      {teammates.length === 0 ? (
        /* You checked in and nobody else did. Saying so is better than an empty screen that
           looks like a loading failure. */
        <ThemedText themeColor="textSecondary">
          Nobody else checked in to this match, so there is nobody to rate.
        </ThemedText>
      ) : teammates.map((player) => {
        /**
         * Cumulative fill, not a single lit box — a star row reads as "how many", so tapping
         * the third star has to fill the first two as well. `stars <= given` is the whole
         * rule; the previous version compared for equality and lit exactly one box, which is
         * a stepper wearing a star's clothes.
         */
        const given = saved[player.id] ?? 0;
        const isRated = saved[player.id] !== undefined;
        return (
          <View key={player.id} style={styles.row}>
            <ThemedText>{player.displayName}</ThemedText>
            <View style={styles.stars}>
              {STAR_CHOICES.map((stars) => {
                const filled = stars <= given;
                return (
                  <Pressable
                    key={stars}
                    accessibilityRole="button"
                    accessibilityLabel={`Rate ${player.displayName} ${stars} ${stars === 1 ? 'star' : 'stars'}`}
                    accessibilityState={{ selected: filled, disabled: pending === player.id }}
                    disabled={pending === player.id}
                    onPress={() => { void rate(player.id, stars); }}
                    style={styles.star}
                  >
                    <ThemedText style={[styles.starGlyph, { color: filled ? theme.warning : theme.border }]}>
                      {filled ? '★' : '☆'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            {/*
              Per player, because a single line at the top of the screen said nothing about
              the tap just made. Muted while unrated so it does not compete with the stars;
              switches to the affirming primary colour the moment one is given, which is the
              nudge to keep going down the list rather than a report card.
            */}
            <ThemedText type="caption" themeColor={isRated ? 'primary' : 'textSecondary'}>
              {isRated ? `Recorded · ${given} ${given === 1 ? 'star' : 'stars'}` : 'Not rated yet'}
            </ThemedText>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.one },
  stars: { flexDirection: 'row' },
  star: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starGlyph: { fontSize: 28, lineHeight: 32 },
});
