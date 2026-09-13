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
  viewerSide,
  size = 'regular',
}: {
  home: Pick<SquadRef, 'name' | 'crest'>;
  away?: Pick<SquadRef, 'name' | 'crest'> | null;
  /** Which side the viewer belongs to, or null when they belong to neither. */
  viewerSide: InvitationSide;
  /** `compact` is the list-row form: the same strip, sized for a card rather than a heading. */
  size?: MatchupSize;
}) {
  const opponent = away ?? null;
  return (
    <View
      style={styles.strip}
      accessibilityLabel={opponent === null
        ? `${home.name}`
        : `${home.name} versus ${opponent.name}`}>
      <SquadSide squad={home} isViewers={viewerSide === 'home'} size={size} />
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
        <SquadCrestMark name={squad.name} crest={squad.crest} size={compact ? 22 : 28} />
        {isViewers && (
          <View
            accessibilityLabel="Your squad"
            style={[styles.viewerMark, compact && styles.viewerMarkCompact]}>
            <ThemedText style={styles.viewerStar}>★</ThemedText>
          </View>
        )}
      </View>
      <ThemedText
        type={compact ? 'default' : 'section'}
        numberOfLines={2}
        style={styles.name}>
        {squad.name}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, width: '100%' },
  /*
    `flex: 1` with `minWidth: 0` on both sides, because two squad names at heading size do not fit
    a phone's width side by side — "Riverside FC" ran off the right edge on first render. Each side
    takes half the row and wraps within it; the crest never shrinks.
  */
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  /*
    A squad name is one long word as often as not — "Knollcrest" broke mid-word at heading size
    before the crest gave the text room back.
  */
  name: { flexShrink: 1, minWidth: 0 },
  versus: { textTransform: 'uppercase', letterSpacing: 1, flexGrow: 0, flexShrink: 0 },
  // Deliberately the pitch marker's geometry and colours — see the note on MatchupStrip.
  viewerMark: {
    position: 'absolute', right: -4, top: -3, width: 15, height: 15,
    alignItems: 'center', justifyContent: 'center', borderRadius: 8,
    backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400',
  },
  viewerMarkCompact: { right: -3, top: -2, width: 11, height: 11, borderRadius: 6 },
  viewerStar: { color: '#765d00', fontSize: 9, lineHeight: 10, fontWeight: '900' },
});
