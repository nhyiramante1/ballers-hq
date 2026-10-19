import type { MatchSummary } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { kickoffLabel } from '@/components/ui/match-card';
import { RsvpBadge } from '@/components/ui/rsvp-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingMark } from '@/view-models/rating';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { matchTitle, venueNeedsSaying } from '@/view-models/match-title';
import { finalMatchResultValue } from '@/view-models/match-result';

/**
 * The demoted sibling of MatchCard for a dominant-hero home screen: one line of
 * identity, one line of truth, and the status pill — not the full roles/count
 * breakdown, which stays reserved for whichever match is next.
 *
 * **CV-40 adds the viewer's own answer to this row.** It carried only `StatusPill`, which
 * says whether the *match* is on — not whether *you* said yes. On a list where the whole
 * question is "have I answered this", that was the missing half, and an unanswered row was
 * indistinguishable from one already committed to.
 */
export function MatchRowCompact({ match, onPress }: { match: MatchSummary; onPress: () => void }) {
  const theme = useTheme();
  const mark = ratingMark(match.viewer);
  const finalResult = finalMatchResultValue(match);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${matchTitle(match)} match at ${match.venue.name}${
        mark === 'rated' ? ', rated' : mark === 'unrated' ? ', not rated yet' : ''
      }${finalResult === null ? '' : `, final result ${finalResult}`}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      {/*
        **Owner review 3: crests on the upcoming rows, squad-vs-squad and home-only alike.**

        **The crest alone, with no name beside it.** The first pass reached for `SquadSide`, which
        draws crest *and* name, so a squad match read "Riverside FC · Riverside FC vs Knollcrest
        United" — the same label twice, in the one place on the screen with no width to spare. The
        row's own title already names both squads; this only has to say *which badge*.
      */}
      {/*
        **Both crests for a squad match — walk-through, 2026-09-15.** Only the home crest showed, so a
        challenge looked like a home-only match with a long title. The away crest overlaps the home
        one, and the title may take two lines: "Knollcrest United vs…" hid the opponent it names.
      */}
      {match.awaySquad ? (
        <View style={styles.crests}>
          <SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={20} />
          <View style={styles.awayCrest}>
            <SquadCrestMark name={match.awaySquad.name} crest={match.awaySquad.crest} size={20} />
          </View>
        </View>
      ) : (
        <SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={20} />
      )}
      <View style={styles.copy}>
        <ThemedText numberOfLines={match.awaySquad ? 2 : 1}>{matchTitle(match)}</ThemedText>
        {/*
          **The squad, which the contract has been carrying for this the whole time.**
          `squadRefSchema`'s own docblock states the requirement — *"every card identifies its
          squad, so a combined feed is never ambiguous"* — and Home is exactly that combined feed.
          Owner-reported 2026-08-25: two matches on the same pitch were indistinguishable, because
          the pitch name was the only thing identifying either of them.

          Second line rather than first: the venue is what a reader scans for, and the squad is
          what disambiguates once two rows share one. Ahead of the kickoff for the same reason —
          it separates the rows that the time alone does not.
        */}
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
          {venueNeedsSaying(match) ? match.venue.name : match.squad.name} · {kickoffLabel(match.kickoffAt, match.squad.timezone)} · {match.counts.confirmed} confirmed
        </ThemedText>
        {finalResult !== null && (
          <ThemedText type="smallBold" numberOfLines={1}>{finalResult}</ThemedText>
        )}
      </View>
      <View style={styles.marks}>
        <StatusPill status={match.status} />
        <RsvpBadge match={match} />
        {/*
          **CV-152. Whether you have rated this one, when the question applies at all.**

          `ratingMark` returns `null` for a match this viewer could never rate, and rendering
          nothing is the point: the owner asked to see that a match *was* rated, and inventing a
          "not rated" mark on a match nobody may rate would advertise an obligation the server
          would refuse to let them discharge.

          **Text, not a colour.** `DESIGN_DIRECTION.md` rejects "color-only statuses" outright,
          and separately "decorative amber where nothing is at risk" — nothing here is at risk, so
          the unrated mark is the app's live/actionable tone rather than a warning, and the rated
          one is deliberately quiet. A rated match is *done*, not *good*; a tick that reads as
          praise for the player would be the wrong mark entirely.
        */}
        {mark !== null && (
          <ThemedText
            type="caption"
            themeColor={mark === 'rated' ? 'textSecondary' : 'primary'}>
            {mark === 'rated' ? 'RATED' : 'NOT RATED'}
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
  copy: { flex: 1, gap: 2 },
  crests: { width: 30, height: 32 },
  awayCrest: { position: 'absolute', left: 10, top: 12 },
  // Stacked rather than side by side: two pills in a row on a narrow phone push the
  // venue name into an ellipsis, and the name is what the reader scans for.
  marks: { alignItems: 'flex-end', gap: Spacing.half },
  pressed: { opacity: 0.78 },
});
