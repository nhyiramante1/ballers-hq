import type { MatchDetail } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import {
  STAR_CHOICES,
  canRateMatch,
  rateableTeammates,
  ratingsAlreadyGiven,
  ratingStoredNotice,
  starRefusal,
  starsAsTenScale,
  tenScaleRefusal,
  starsLabel,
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
  /** What is currently typed per player, before it is accepted or refused. */
  const [draft, setDraft] = useState<Record<string, string>>({});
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

  /**
   * Reads the typed ten-point figure and stores it as stars. Silent when the box is untouched or
   * unchanged, so tabbing past a field nobody edited never writes and never scolds.
   */
  const submitTyped = useCallback(async (playerId: string) => {
    const raw = draft[playerId];
    if (raw === undefined) return;
    const parsed = tenScaleRefusal(raw);
    if ('message' in parsed) { setError(parsed.message); return; }
    setDraft((current) => { const next = { ...current }; delete next[playerId]; return next; });
    if (saved[playerId] === parsed.stars) return;
    await rate(playerId, parsed.stars);
  }, [draft, rate, saved]);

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
              **The typed ten-point rating — CV-130, owner 2026-08-25.** It replaces the ±0.1
              stepper, which the owner judged insufficient: *"it should be a box where I can type
              in the rating like 8.7 … as an alternative to the star clicking."*

              **Units, not a second opinion.** Ten-scale halves to stars, so 5★ and 10.0 are the
              same number reaching the server — the owner's condition, in as many words: *"the
              same looking rating on both surfaces must be applied the same in the backend."*
              `ratings.overall` was widened from `integer` and stars from tenths to 0.05 in the
              same pass, precisely so an odd figure like 8.7 survives storage instead of coming
              back as 8.6.

              **Available before any rating exists**, unlike the stepper it replaces. A stepper
              had nothing to adjust until a star was tapped; a box is the alternative path in, so
              gating it behind the fast path would defeat the point of offering it.

              Saves on submit, like every star tap here — the screen has no Save button on
              purpose, because the server's unique `(match, rater, ratee)` makes a second write a
              correction rather than a duplicate.
            */}
            <View style={styles.tenScale}>
              <ThemedText type="small" themeColor="textSecondary">or type</ThemedText>
              <TextInput
                accessibilityLabel={`Type ${player.displayName}'s rating out of 10`}
                keyboardType="decimal-pad"
                inputMode="decimal"
                maxLength={4}
                editable={pending !== player.id}
                placeholder="8.7"
                placeholderTextColor={theme.border}
                value={draft[player.id] ?? (isRated ? starsAsTenScale(given).toFixed(1) : '')}
                onChangeText={(text) => setDraft((current) => ({ ...current, [player.id]: text }))}
                onSubmitEditing={() => { void submitTyped(player.id); }}
                onBlur={() => { void submitTyped(player.id); }}
                style={[styles.tenInput, { borderColor: theme.border, color: theme.text }]}
              />
              <ThemedText type="small" themeColor="textSecondary">/ 10</ThemedText>
            </View>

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
  tenScale: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  tenInput: { minWidth: 72, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 18, fontWeight: '800', textAlign: 'center' },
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
