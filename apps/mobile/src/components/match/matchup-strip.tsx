import type { SquadRef } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { InvitationSide } from '@/view-models/invitation-banner';

/**
 * **Who is playing, said with crests — owner review 3.**
 *
 * **Owner:** *"I still can't tell what team I am on"*, after a small caption had already been added
 * saying exactly that in words. A line of text under a title of two squad names is not where the
 * eye goes. Their own remedy: *"a horizontal tab where we have squad a vs squad b with crest"*, and
 * *"for the same squad match or home only we would have just the one squad with the crest."*
 *
 * **The viewer's own squad carries the same yellow star its own player carries on the pitch.** The
 * owner asked for the two marks to match, and they should: one mark meaning *this is you* is worth
 * more than two marks that each mean it somewhere else.
 *
 * **A home-only match gets the same strip with one squad**, because *"which squad is playing there"*
 * is a fact that screen never stated at all — it only ever said where.
 */
export type MatchupSize = 'regular' | 'compact';

export function MatchupStrip({
  home,
  away,
  opponentName,
  viewerSide,
  size = 'regular',
}: {
  home: Pick<SquadRef, 'name' | 'crest'>;
  away?: Pick<SquadRef, 'name' | 'crest'> | null;
  opponentName?: string | null;
  /** Which side the viewer belongs to, or null when they belong to neither. */
  viewerSide: InvitationSide;
  /** `compact` is the list-row form: the same strip, sized for a card rather than a heading. */
  size?: MatchupSize;
}) {
  const opponent = away ?? null;
  return (
    <View
      style={styles.strip}
      accessibilityLabel={opponent === null && opponentName == null
        ? `${home.name}`
        : `${home.name} versus ${opponent?.name ?? opponentName}`}>
      <SquadSide squad={home} isViewers={viewerSide === 'home'} size={size} />
      {opponent === null && opponentName != null && (
        <>
          <ThemedText type="caption" themeColor="textSecondary" style={styles.versus}>vs</ThemedText>
          {/*
            **Laid out like a squad, marked as not on the app — owner, 2026-09-15:** "the formatting of
            the text for the typed squad could be a little better". The bare name sat unaligned where a
            crest and name sit on the other side. It now takes the same crest slot (initials, since it
            has no crest) and says in one small line that it is not on the app.
          */}
          <View style={styles.side}>
            <SquadCrestMark name={opponentName} crest={null} size={size === 'compact' ? 22 : 24} />
            <View style={styles.offAppCopy}>
              <ThemedText accessibilityLabel={`${opponentName}, not on the app`} type="default" numberOfLines={2} style={[styles.name, size === 'regular' && styles.nameRegular]}>{opponentName}</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">Not on the app</ThemedText>
            </View>
          </View>
        </>
      )}
      {opponent !== null && (
        <>
          <ThemedText type="caption" themeColor="textSecondary" style={styles.versus}>vs</ThemedText>
          <SquadSide squad={opponent} isViewers={viewerSide === 'away'} size={size} />
        </>
      )}
    </View>
  );
}

/** Exported for test: the mark decision is this component's prop, not its rendered output. */
export function SquadSide({
  squad,
  isViewers,
  size = 'regular',
}: {
  squad: Pick<SquadRef, 'name' | 'crest'>;
  isViewers: boolean;
  size?: MatchupSize;
}) {
  const compact = size === 'compact';
  return (
    <View style={styles.side}>
      <View>
        <SquadCrestMark name={squad.name} crest={squad.crest} size={compact ? 22 : 24} />
        {isViewers && (
          <View
            accessibilityLabel="Your squad"
            style={[styles.viewerMark, compact && styles.viewerMarkCompact]}>
            <ThemedText style={styles.viewerStar}>★</ThemedText>
          </View>
        )}
      </View>
      {/*
        **Body size with heading weight, not heading size.** At heading size a long single word —
        "Knollcrest" — cannot fit half a phone's width beside a crest, and the renderer breaks it
        mid-word, which is what the owner was seeing. Dropping one step in size while keeping the
        weight buys a whole line back without the pairing losing its prominence.
      */}
      <ThemedText type="default" numberOfLines={2} style={[styles.name, !compact && styles.nameRegular]}>
        {squad.name}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  offAppCopy: { flex: 1, minWidth: 0 },
  /*
    **`flex-start`, not `center` — owner review 4.** With one squad's name wrapping to two lines and
    the other's fitting on one, centring put the longer name's text both above *and* below the
    shorter one's line, and the row read as misaligned without an obvious cause. Aligning to the top
    means both names start on the same line and a long one simply runs further down.
  */
  strip: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, width: '100%' },
  /*
    `flex: 1` with `minWidth: 0` on both sides, because two squad names at heading size do not fit
    a phone's width side by side — "Riverside FC" ran off the right edge on first render. Each side
    takes half the row and wraps within it; the crest never shrinks.
  */
  /*
    Tight, because the name is what has to fit. A squad name is one long word as often as not, and
    at heading size "Knollcrest" needs every point the crest and the gaps can give back before the
    renderer breaks it mid-word.
  */
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  /*
    A squad name is one long word as often as not — "Knollcrest" broke mid-word at heading size
    before the crest gave the text room back.
  */
  name: { flexShrink: 1, minWidth: 0 },
  nameRegular: { fontSize: 17, lineHeight: 21, fontWeight: '800' },
  // Nudged onto the first line of the names rather than the middle of the tallest side.
  versus: { textTransform: 'uppercase', letterSpacing: 1, flexGrow: 0, flexShrink: 0, paddingTop: 8 },
  // Deliberately the pitch marker's geometry and colours — see the note on MatchupStrip.
  viewerMark: {
    // Keep the own-squad hint on the crest's outer edge, not in the identity seam between
    // the crest and squad name. The latter made the marker read like part of the name.
    position: 'absolute', left: -4, top: -3, width: 15, height: 15,
    alignItems: 'center', justifyContent: 'center', borderRadius: 8,
    backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400',
  },
  viewerMarkCompact: { left: -3, top: -2, width: 11, height: 11, borderRadius: 6 },
  viewerStar: { color: '#765d00', fontSize: 9, lineHeight: 10, fontWeight: '900' },
});
