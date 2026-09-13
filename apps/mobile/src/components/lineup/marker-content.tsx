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

export function LineupMarkerContent({
  player,
  colour,
  isViewer,
  density = 'standard',
}: {
  player: MatchPlayer;
  colour: TeamColours[Team];
  isViewer: boolean;
  density?: MarkerDensity;
}) {
  return (
    <View style={[styles.content, densityStyle[density]]}>
      <View style={styles.jerseyWrap}>
        <PlayerJersey colour={colour} number={player.jerseyNo} />
        {isViewer && (
          <View accessibilityLabel="You" style={styles.viewerMark}>
            <ThemedText style={styles.viewerStar}>★</ThemedText>
          </View>
        )}
      </View>
      <ThemedText style={styles.positionLabel}>
        {compactPreferredPosition(player.preferredPositions?.[0] ?? null)}
      </ThemedText>
      <ThemedText style={styles.ratingText}>{player.rating ?? START_RATING}</ThemedText>
      <ThemedText numberOfLines={1} style={styles.playerName}>
        {compactLineupName(player.displayName)}
      </ThemedText>
    </View>
  );
}

const densityStyle = StyleSheet.create({
  roomy: { transform: [{ scale: 1.12 }] },
  standard: { transform: [{ scale: 1 }] },
  dense: { transform: [{ scale: 0.78 }] },
});

const styles = StyleSheet.create({
  content: { position: 'relative', width: 72, height: 50 },
  positionLabel: { position: 'absolute', left: 2, top: 27, color: 'rgba(255,255,255,0.58)', fontSize: 7, lineHeight: 9, fontWeight: '800' },
  jerseyWrap: { position: 'absolute', left: 17, top: 1, width: 38, height: 34 },
  playerName: { position: 'absolute', left: 1, right: 1, top: 36, color: '#ffffff', fontSize: 10, lineHeight: 12, fontWeight: '800', textAlign: 'center', textShadowColor: '#07180d', textShadowRadius: 3 },
  ratingText: { position: 'absolute', right: 2, top: 27, color: 'rgba(255,255,255,0.78)', fontSize: 7, lineHeight: 9, fontWeight: '900' },
  viewerMark: { position: 'absolute', right: -5, top: 0, width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  viewerStar: { color: '#765d00', fontSize: 9, lineHeight: 10, fontWeight: '900' },
});
