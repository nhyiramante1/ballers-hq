import type { Position } from '@campus-ball/shared';
import { START_RATING } from '@campus-ball/shared';
import type { MatchPlayer, TeamColours } from '@campus-ball/shared/contract';
import type { Team } from '@campus-ball/shared';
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

export function LineupMarkerContent({
  player,
  colour,
  isViewer,
  density = 'standard',
  scale = 1,
}: {
  player: MatchPlayer;
  colour: TeamColours[Team];
  isViewer: boolean;
  density?: MarkerDensity;
  /** Perspective size from the angled pitch; multiplies the density factor. */
  scale?: number;
}) {
  const f = DENSITY_FACTOR[density] * scale;
  const px = (value: number) => value * f;
  return (
    <View style={[styles.content, markerBox(f)]}>
      <View style={[styles.jerseyWrap, { left: px(17), top: px(1), width: px(38), height: px(34) }]}>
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
        style={[styles.positionLabel, { left: px(8), width: px(30), top: px(27), fontSize: px(player.preferredPositions?.[0] ? 7 : 6), lineHeight: px(10) }]}>
        {compactPreferredPosition(player.preferredPositions?.[0] ?? null)}
      </ThemedText>
      <ThemedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} maxFontSizeMultiplier={1.2}
        style={[styles.ratingText, { right: px(12), width: px(18), top: px(27), fontSize: px(8), lineHeight: px(10), textShadowRadius: px(2) }]}>
        {player.rating ?? START_RATING}
      </ThemedText>
      <ThemedText
        numberOfLines={1}
        style={[styles.playerName, { left: px(1), right: px(1), top: px(36), fontSize: px(10), lineHeight: px(12), textShadowRadius: px(3) }]}>
        {compactLineupName(player.displayName)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { position: 'relative' },
  positionLabel: { position: 'absolute', color: 'rgba(255,255,255,0.58)', fontWeight: '800' },
  jerseyWrap: { position: 'absolute' },
  playerName: { position: 'absolute', color: '#ffffff', fontWeight: '800', textAlign: 'center', textShadowColor: '#07180d' },
  ratingText: { position: 'absolute', color: '#ffffff', fontWeight: '900', textAlign: 'right', textShadowColor: '#07180d' },
  viewerMark: { position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  viewerStar: { color: '#765d00', fontWeight: '900' },
});
