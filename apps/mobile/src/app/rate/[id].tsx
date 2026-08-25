import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import {
  STAR_CHOICES,
  canRateMatch,
  canStepStars,
  rateableTeammates,
  ratingsAlreadyGiven,
  ratingStoredNotice,
  starRefusal,
  starsLabel,
  stepStars,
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
            <View style={styles.who}>
              <ThemedText numberOfLines={1}>{player.displayName}</ThemedText>
              {/*
                **The rating they already carry — owner 2026-08-25.** You are being asked for a
                number about somebody with no sense of where they currently stand, which makes a
                rating a guess against nothing.
                
                **This is their published rating, deliberately, and not this match's running
                average.** The docblock at the top of this screen explains why nothing about *this*
                match is shown back: `MIN_RATERS_TO_APPLY` is 2 precisely so a rating cannot be
                attributed to a person, and a live tally here would undo that. The published number
                is already on their card and their profile, so showing it reveals nothing new.
              */}
              {player.rating != null && (
                <ThemedText type="small" themeColor="textSecondary">Now {player.rating}</ThemedText>
              )}
            </View>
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
              CV-100. The one-decimal score the owner asked for when this flow was written, and
              `FUTURE_PRODUCT_BRIEF.md` has carried since: the star tap is the fast path, and
              this is the opt-in beside it rather than a replacement for it.

              **Shown only once a rating exists**, because ±0.1 has nothing to adjust before
              then — the first act is still a tap, which is what keeps the fast path fast.

              Each press saves, like every star tap on this screen. That is deliberate and not
              an oversight about chattiness: the screen has no Save button on purpose, because
              the server's unique `(match, rater, ratee)` makes a second write a correction
              rather than a duplicate, and a batched draft would create exactly the state this
              screen refuses — a rating that exists on screen and not in the database.
            */}
            {isRated && (
              <View style={styles.stepper}>
                {([-1, 1] as const).map((direction) => {
                  const enabled = canStepStars(given, direction) && pending !== player.id;
                  return (
                    <Pressable
                      key={direction}
                      accessibilityRole="button"
                      accessibilityLabel={
                        `${direction === 1 ? 'Increase' : 'Decrease'} ${player.displayName}'s rating by one tenth`
                      }
                      accessibilityState={{ disabled: !enabled }}
                      disabled={!enabled}
                      onPress={() => { void rate(player.id, stepStars(given, direction)); }}
                      style={[styles.step, { borderColor: theme.border }]}
                    >
                      <ThemedText style={{ color: enabled ? theme.text : theme.border }}>
                        {direction === 1 ? '+0.1' : '−0.1'}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/*
              Per player, because a single line at the top of the screen said nothing about
              the tap just made. Muted while unrated so it does not compete with the stars;
              switches to the affirming primary colour the moment one is given, which is the
              nudge to keep going down the list rather than a report card.

              `starsLabel` so a stepped 4.3 reads as itself while a plain tap stays "4" — a
              trailing zero would make the fast path look like a measurement.
            */}
            <ThemedText type="caption" themeColor={isRated ? 'primary' : 'textSecondary'}>
              {isRated
                ? `Recorded · ${starsLabel(given)} ${given === 1 ? 'star' : 'stars'}`
                : 'Not rated yet'}
            </ThemedText>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // `row` is a column (name, then the star strip), so this only groups the name with the
  // rating beneath it. No `flex` — in a column parent that would stretch the group vertically.
  who: { minWidth: 0, gap: 1 },
  row: { gap: Spacing.one },
  stars: { flexDirection: 'row' },
  star: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starGlyph: { fontSize: 28, lineHeight: 32 },
  stepper: { flexDirection: 'row', gap: Spacing.one },
  // Full touch target, like the stars. These are tapped outdoors in a hurry, and CV-80 records
  // 32pt controls as a finding on this codebase rather than a matter of taste.
  step: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.one,
    borderWidth: 1,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
