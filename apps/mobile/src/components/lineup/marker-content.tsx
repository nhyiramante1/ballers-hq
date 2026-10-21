import type { Position } from '@campus-ball/shared';
import { START_RATING } from '@campus-ball/shared';
import type { MatchPlayer, TeamColours } from '@campus-ball/shared/contract';
import { playerHasArrived } from '@campus-ball/shared/match-rules';
import type { Team } from '@campus-ball/shared';
import type { FormDirection } from '@campus-ball/shared/day-ranking';
import { StyleSheet, View } from 'react-native';

import { PlayerJersey } from '@/components/lineup/jersey';
import { ThemedText } from '@/components/themed-text';

/**
 * **One player as drawn on a pitch — extracted from `formation-pitch` 2026-09-14.**
 *
 * **Owner:** *"the lineup here in the preview that actually does show the slanted view doesn't have
 * all the features the previous one had — there is no rating and no position for each player and
 * then for some reason the names are capitalized… the simple solution is to just reuse the per
 * player template."*
 *
 * The angled pitch had drawn its own marker — a shirt and an upper-cased first name — which is the
 * third time on this board that one idea grew a second implementation. **This is the template, and
 * both pitches now render it**, so a change to how a player is drawn reaches both drawings.
 *
 * **It excludes the gesture shell deliberately.** The flat pitch wraps this in a `Pressable` and a
 * `GestureDetector`; the angled pitch is read-only and needs neither. Keeping the shell outside also
 * keeps this module clear of `react-native-gesture-handler`, which vitest cannot load — the same
 * reason the jersey was extracted.
 */
export type MarkerDensity = 'roomy' | 'standard' | 'dense';

/** Roomier markers for a small lineup, tighter ones for a crowded pitch — shared by every pitch. */
export function formationDensity(playerCount: number): MarkerDensity {
  if (playerCount <= 8) return 'roomy';
  if (playerCount >= 18) return 'dense';
  return 'standard';
}

export function compactLineupName(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? 'Player';
  const first = parts[0] ?? 'Player';
  const last = parts.at(-1);
  return last ? `${first} ${last.slice(0, 1).toUpperCase()}.` : first;
}

export function compactPreferredPosition(position: Position | null): string {
  return position?.toUpperCase() ?? 'NO PREF';
}

/** The accessibility sentence both pitches announce for a player. */
export function markerLabel(player: MatchPlayer, isViewer: boolean): string {
  const preferred = player.preferredPositions?.[0] ?? null;
  return `${compactLineupName(player.displayName)}, rating ${player.rating ?? START_RATING}, `
    + `prefers ${preferred ?? 'no position'}${isViewer ? ', you' : ''}`;
}

/**
 * **Sized, never scaled — owner, 2026-09-30: "why is the pitch a little blurred".** Density and the
 * angled pitch's perspective used to shrink a full-size marker with a `scale` transform, which on iOS
 * draws the text and shirt at full size and then resamples the result, so the small labels went soft.
 * Every dimension and font size is now multiplied by `factor` instead, so each marker is laid out and
 * rasterised at the size it is shown.
 */
export const DENSITY_FACTOR: Record<MarkerDensity, number> = { roomy: 1.12, standard: 1, dense: 0.78 };

/** The marker's own box at a factor — callers centre it with half of these. */
export function markerBox(factor: number): { width: number; height: number } {
  return { width: 72 * factor, height: 50 * factor };
}

/**
 * **Who is actually here, drawn on the pitch — #273, owner 2026-10-18.**
 *
 * Kickoff was 5 PM and much of the squad arrived long after it. Standing at the pitch, the useful
 * question is not who is in the lineup but who is *present*, and the lineup was answering the
 * first while being read for the second.
 *
 * **Off unless the caller asks**, and the match screen asks only once the match is live. Before
 * kickoff nobody has arrived, so dimming every marker would turn the whole pitch grey and read as
 * a rendering fault rather than as information. It also leaves the lineup editor — where this
 * would be pure noise — untouched by default.
 *
 * **Dimmed, not hidden, and the slot stays.** A missing marker says "not picked"; a faded one
 * says "picked, not here yet", which is the distinction the person waiting cares about. The clock
 * is drawn as well as the fade because colour alone is not an accessible signal, and a shirt at
 * 45% opacity on a green pitch is easy to misread as a rendering artefact.
 */
export function LineupMarkerContent({
  player,
  colour,
  isViewer,
  density = 'standard',
  scale = 1,
  showArrival = false,
  ratingText,
  position,
  ratingFormDirection,
}: {
  player: MatchPlayer;
  colour: TeamColours[Team];
  isViewer: boolean;
  density?: MarkerDensity;
  /** Perspective size from the angled pitch; multiplies the density factor. */
  scale?: number;
  /** Live matches only: fade and flag the players who have not turned up — #273. */
  showArrival?: boolean;
  /** Match-day presentations supply a day score, or null to withhold it. */
  ratingText?: string | null;
  /** A played role can override the regular preferred-position label. */
  position?: Position;
  /** Day-rating presentations only; shape and colour both communicate the comparison. */
  ratingFormDirection?: FormDirection;
}) {
  const f = DENSITY_FACTOR[density] * scale;
  const px = (value: number) => value * f;
  const awaited = showArrival && !playerHasArrived(player);
  return (
    /*
      Spread rather than `awaited && styles.awaited`: that leaves a literal `false` in the style
      array, and `angled-formation-pitch.test.tsx` introspects these entries with `'transform' in
      style`, which throws on anything that is not an object. React Native tolerates falsy entries;
      code that reads the array does not, so the array stays objects-only.
    */
    <View style={[styles.content, markerBox(f)]}>
      {/*
        **The clock sits outside the fade, and that is the whole point of it.**

        It began as a child of the faded wrapper, so the badge compensating for the 45% opacity
        was itself drawn at 45% — a grey smudge on a dim shirt, which is the exact failure the
        badge exists to prevent. Opacity multiplies down a subtree and cannot be undone by a
        child, so the fade now wraps the player and the flag is its sibling.
      */}
      {awaited && (
        <ThemedText
          accessibilityLabel={`${player.displayName} has not arrived yet`}
          style={[styles.awaitedClock, { left: px(2), top: px(1), fontSize: px(12), lineHeight: px(14) }]}>
          🕐
        </ThemedText>
      )}
      <View style={[styles.jerseyWrap, { left: px(17), top: px(1), width: px(38), height: px(34) }, ...(awaited ? [styles.awaited] : [])]}>
        <PlayerJersey colour={colour} number={player.jerseyNo} scale={f} />
        {isViewer && (
          <View
            accessibilityLabel="You"
            style={[styles.viewerMark, { right: px(-5), width: px(15), height: px(15), borderRadius: px(8) }]}>
            <ThemedText style={[styles.viewerStar, { fontSize: px(9), lineHeight: px(10) }]}>★</ThemedText>
          </View>
        )}
      </View>
      <ThemedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2}
        style={[styles.positionLabel, { left: px(8), width: px(30), top: px(27), fontSize: px(player.preferredPositions?.[0] ? 7 : 6), lineHeight: px(10) }, ...(awaited ? [styles.awaited] : [])]}>
        {compactPreferredPosition(position ?? player.preferredPositions?.[0] ?? null)}
      </ThemedText>
      {ratingText !== null && <ThemedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} maxFontSizeMultiplier={1.2}
        style={[styles.ratingText, { right: px(14), width: px(18), top: px(27), fontSize: px(8), lineHeight: px(10), textShadowRadius: px(2) }, ...(awaited ? [styles.awaited] : [])]}>
        {ratingText ?? player.rating ?? START_RATING}
      </ThemedText>}
      {ratingText != null && ratingFormDirection && <ThemedText
        testID={`rating-form-${player.id}`} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[styles.formArrow, { right: px(2), width: px(10), top: px(27), fontSize: px(10), lineHeight: px(11),
          color: ratingFormDirection === 'up' ? '#7ee0a0' : '#ff9b9b' }]}>
        {ratingFormDirection === 'up' ? '↑' : '↓'}
      </ThemedText>}
      <ThemedText
        numberOfLines={1}
        style={[styles.playerName, { left: px(1), right: px(1), top: px(36), fontSize: px(10), lineHeight: px(12), textShadowRadius: px(3) }, ...(awaited ? [styles.awaited] : [])]}>
        {compactLineupName(player.displayName)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  /**
   * 45%: enough that the shirt colour and the name are still legible — the squad needs to know
   * *who* is missing, not merely that somebody is — while clearly reading as secondary to the
   * players standing on the pitch.
   */
  awaited: { opacity: 0.45 },
  awaitedClock: { position: 'absolute', zIndex: 2 },
  content: { position: 'relative' },
  positionLabel: { position: 'absolute', color: 'rgba(255,255,255,0.58)', fontWeight: '800' },
  jerseyWrap: { position: 'absolute' },
  playerName: { position: 'absolute', color: '#ffffff', fontWeight: '800', textAlign: 'center', textShadowColor: '#07180d' },
  ratingText: { position: 'absolute', color: '#ffffff', fontWeight: '900', textAlign: 'right', textShadowColor: '#07180d' },
  formArrow: { position: 'absolute', fontWeight: '900', textAlign: 'center', textShadowColor: '#07180d', textShadowRadius: 2 },
  viewerMark: { position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  viewerStar: { color: '#765d00', fontWeight: '900' },
});
