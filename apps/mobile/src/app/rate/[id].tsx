import type { MatchDetail } from '@campus-ball/shared/contract';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SquadSide } from '@/components/match/matchup-strip';
import { RateWideContext } from '@/components/rating/rate-wide-context';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import {
  STAR_CHOICES,
  canRateMatch,
  mvpCandidates,
  opponentRatingConsentNotice,
  rateableSquadGroups,
  rateableTeammates,
  ratingEmptyNotice,
  ratingsAlreadyGiven,
  ratingStoredNotice,
  starRefusal,
  starsAsTenScale,
  tenScaleRefusal,
  starsLabel,
} from '@/view-models/rating';

const BACK = <BackButton />;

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
  const [mvpSelection, setMvpSelection] = useState<string | null>(null);
  const [mvpPending, setMvpPending] = useState(false);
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
        setMvpSelection(loaded.viewer.mvpVotePlayerId ?? null);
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

  const voteMvp = useCallback(async (playerId: string) => {
    setMvpPending(true);
    setError(null);
    try {
      await api.voteForMvp(id, playerId);
      setMvpSelection(playerId);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not save that MVP pick.');
    } finally {
      setMvpPending(false);
    }
  }, [api, id]);

  const clearMvp = useCallback(async () => {
    setMvpPending(true);
    setError(null);
    try {
      await api.clearMvpVote(id);
      setMvpSelection(null);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not clear that MVP pick.');
    } finally {
      setMvpPending(false);
    }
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

  /**
   * **CV-153. Save has a real job, and it is not reassurance.**
   *
   * A typed figure only reaches the server on blur or submit. So somebody who types `8.7` and
   * presses Save without leaving the box has, today, written nothing — the one path on this screen
   * where a rating is genuinely lost. This flushes every outstanding draft before confirming.
   *
   * **Autosave stays exactly as it was** (owner, 2026-08-31). Save is an acknowledgement layered
   * over writes that already happen, not the thing that performs them. Making it the only writer
   * would mean rating four players, walking away, and losing four ratings — which is worse than
   * the invisibility it was meant to fix.
   */
  const [justSaved, setJustSaved] = useState(false);
  const outstanding = Object.keys(draft).length;
  const saveAll = useCallback(async () => {
    setJustSaved(false);
    for (const playerId of Object.keys(draft)) {
      await submitTyped(playerId);
    }
    setJustSaved(true);
  }, [draft, submitTyped]);

  if (loading) {
    return <CenteredLoadingScreen label="Loading ratings…" pinnedHeader={BACK} />;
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
      <Screen
        pinnedHeader={BACK}
        wideLayout
        wideContext={<RateWideContext match={detail} />}>
        <ThemedText type="title">Ratings are closed</ThemedText>
        <ThemedText themeColor="textSecondary">
          You can rate the people you played with for a day after the final whistle, and only if
          you checked in.
        </ThemedText>
      </Screen>
    );
  }

  const teammates = rateableTeammates(detail, viewerUserId);
  const mvpPlayers = mvpCandidates(detail);
  const viewerSquadId = detail.players.find((player) => player.userId === viewerUserId)?.squadId ?? null;
  const mvpSquad = viewerSquadId === detail.squad.id
    ? detail.squad
    : viewerSquadId === detail.awaySquad?.id ? detail.awaySquad : null;
  /**
   * Owner review 3: a squad match is rated squad by squad, the viewer's own side first. The flat
   * list stays exactly as it was for matches that were never two squads — `rateableSquadGroups`
   * returns a single unlabelled group for those.
   */
  const groups = rateableSquadGroups(detail, viewerUserId);
  const opponentNotice = opponentRatingConsentNotice(detail, viewerUserId);

  return (
    <Screen
      pinnedHeader={BACK}
      wideLayout
      wideContext={<RateWideContext match={detail} />}>
      <ThemedText type="caption" themeColor="primary">RATE</ThemedText>
      <ThemedText type="title">Today's ratings</ThemedText>
      {/* Walk-through, 2026-09-15: "Saved." sat above a list where nobody had been rated yet. */}
      <ThemedText themeColor="textSecondary">
        {Object.keys(saved).length > 0 ? ratingStoredNotice() : 'Ratings stay hidden until everyone has had their say.'}
      </ThemedText>

      {detail.viewer.canVoteMvp && (
        <View style={[styles.mvpCard, { borderColor: theme.divider, backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="caption" themeColor="primary">MVP</ThemedText>
          <ThemedText type="section">
            {detail.awaySquad ? `Pick your ${mvpSquad?.name ?? 'squad'} MVP` : 'Pick the match MVP'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            One optional vote. You can change it until ratings close; totals stay hidden.
          </ThemedText>
          {mvpPlayers.length === 0 ? (
            <ThemedText themeColor="textSecondary">No teammate is available for an MVP vote.</ThemedText>
          ) : mvpPlayers.map((player) => {
            const selected = mvpSelection === player.id;
            return (
              <Pressable
                key={`mvp:${player.id}`}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: mvpPending }}
                accessibilityLabel={`Vote ${player.displayName} MVP`}
                disabled={mvpPending}
                onPress={() => { void voteMvp(player.id); }}
                style={[styles.mvpChoice, { borderColor: selected ? theme.primary : theme.divider }]}
              >
                <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
                <ThemedText style={styles.mvpName}>{player.displayName}</ThemedText>
                <ThemedText type="small" themeColor={selected ? 'primary' : 'textSecondary'}>
                  {selected ? 'MVP pick · Saved' : 'Choose'}
                </ThemedText>
              </Pressable>
            );
          })}
          {mvpSelection !== null && (
            <ActionButton
              label="Clear vote"
              tone="secondary"
              disabled={mvpPending}
              onPress={() => { void clearMvp(); }}
            />
          )}
        </View>
      )}

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}

      {opponentNotice && (
        <ThemedText type="small" themeColor="textSecondary">{opponentNotice}</ThemedText>
      )}

      {teammates.length === 0 ? (
        /* One generic message also covers a private opt-out or block without disclosing which
           relationship made a checked-in opponent unavailable. */
        <ThemedText themeColor="textSecondary">
          {ratingEmptyNotice(detail, viewerUserId)}
        </ThemedText>
      ) : groups.flatMap((group) => [
        group.squad === null && group.label === null ? null : (
          <View key={`heading:${group.key}`} style={styles.squadHeading}>
            {group.squad === null
              ? <ThemedText type="label" themeColor="textSecondary">{group.label}</ThemedText>
              : <SquadSide squad={group.squad} isViewers={group.isViewers} size="compact" />}
          </View>
        ),
        ...group.players.map((player) => {
        /**
         * Cumulative fill, not a single lit box — a star row reads as "how many", so tapping
         * the third star has to fill the first two as well. `stars <= given` is the whole
         * rule; the previous version compared for equality and lit exactly one box, which is
         * a stepper wearing a star's clothes.
         */
        const given = saved[player.id] ?? 0;
        const isRated = saved[player.id] !== undefined;
        return (
          /*
            **A card each — CV-153, owner 2026-08-31**, matching `squad/manage.tsx`, which is the
            screen the owner pointed at. The rows were four unseparated stacks of name, stars, box
            and status, so the eye had to work out where one player ended and the next began while
            standing on a touchline.

            The avatar is not decoration: after CV-142 the demo roster carries real pictures, and
            on a real squad this is the same face shown on the roster and the profile. Recognising
            who you are rating is the whole task.
          */
          <View key={player.id} style={[styles.card, { borderColor: theme.divider, backgroundColor: theme.backgroundElement }]}>
            <View style={styles.who}>
              <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
              <View style={styles.whoText}>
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

              Saves on submit, like every star tap here, because the server's unique
              `(match, rater, ratee)` makes a second write a correction rather than a duplicate.

              **This used to end "the screen has no Save button on purpose" — CV-153 removed that,
              and the reasoning is worth keeping rather than deleting.** It was sound while every
              path wrote on blur. What it missed is the gap it leaves: a figure typed and never
              blurred has not been written at all. The Save button below flushes exactly that, so
              it is a real writer for the one case, and an acknowledgement for the rest.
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
        }),
      ])}

      {/*
        **CV-153.** The docblock on the typed box used to end *"the screen has no Save button on
        purpose"* — true when every path wrote on blur, and the owner overruled it on 2026-08-31
        after watching the screen say "Saved." at the top while every row read "Not rated yet".
        Both were accurate. Together they read as a failure.

        It flushes outstanding drafts rather than only reassuring, so the label says what it will
        do. Rendered only when there is somebody to rate — a Save button under "nobody checked in"
        would be a control with nothing to act on.
      */}
      {teammates.length > 0 && (
        <View style={styles.saveBar}>
          <ActionButton
            label={outstanding > 0 ? 'Save ratings' : 'Saved'}
            accessibilityLabel={outstanding > 0
              ? `Save ${outstanding} typed ${outstanding === 1 ? 'rating' : 'ratings'}`
              : 'All ratings saved'}
            disabled={pending !== null}
            onPress={() => { void saveAll(); }}
          />
          <ThemedText type="caption" themeColor={justSaved && outstanding === 0 ? 'primary' : 'textSecondary'}>
            {outstanding > 0
              ? `${outstanding} typed ${outstanding === 1 ? 'rating is' : 'ratings are'} not saved yet`
              : justSaved
                ? 'All ratings saved.'
                : 'Every rating saves as you give it.'}
          </ThemedText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  mvpCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two },
  mvpChoice: { minHeight: MinTouchTarget, borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.two, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  mvpName: { flex: 1 },
  /* The pill that says whose half of the list this is. Spaced above, not around, so the first
     group sits tight under the screen's own heading. */
  squadHeading: { paddingTop: Spacing.two, paddingBottom: Spacing.one },
  // `row` is a column (name, then the star strip), so this only groups the name with the
  // rating beneath it. No `flex` — in a column parent that would stretch the group vertically.
  tenScale: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  tenInput: { minWidth: 72, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  // The avatar sits beside the name, so this row is horizontal and `whoText` carries the stack.
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  whoText: { minWidth: 0, flexShrink: 1, gap: 1 },
  // One player, one bounded surface — the same treatment `squad/manage.tsx` gives a member.
  card: { gap: Spacing.one, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
  saveBar: { gap: Spacing.one },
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
