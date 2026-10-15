import type { TeamColours } from '@campus-ball/shared/contract';
import type { Team } from '@campus-ball/shared';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import jerseyBlack from '@/assets/images/jersey/black.webp';
import jerseyBlue from '@/assets/images/jersey/blue.webp';
import jerseyGreen from '@/assets/images/jersey/green.webp';
import jerseyRed from '@/assets/images/jersey/red.webp';
import jerseyWhite from '@/assets/images/jersey/white.webp';
import jerseyYellow from '@/assets/images/jersey/yellow.webp';
import { TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { ThemedText } from '@/components/themed-text';

/**
 * **The shirt, on its own — extracted from `formation-pitch` 2026-09-14.**
 *
 * Two surfaces draw players now: the flat pitch and the angled hidden-lineup pitch. The angled one
 * drew its own rounded rectangle and **the owner read it as a square rather than a shirt**, which
 * is what two copies of an idea always end in.
 *
 * **It is a separate file rather than an export from `formation-pitch` because of the import
 * graph.** That module pulls `react-native-gesture-handler`, which vitest cannot load (CN-15), so
 * sharing the artwork through it would have made the angled pitch untestable in the fast lane. The
 * shirt needs image and colour, nothing about gestures.
 */
export const JERSEY_ART: Record<TeamColours[Team], unknown> = {
  green: jerseyGreen,
  white: jerseyWhite,
  blue: jerseyBlue,
  red: jerseyRed,
  yellow: jerseyYellow,
  black: jerseyBlack,
};

/** The empty shirt a drop zone shows — CV-184. Opacity and any outline belong to the caller. */
export function GhostJersey({ colour }: { colour: TeamColours[Team] }) {
  return <Image source={JERSEY_ART[colour] as never} style={styles.art} contentFit="contain" />;
}

/** A placed player's shirt, with their number on the back. */
export function PlayerJersey({ colour, number, nickname, scale = 1 }: {
  colour: TeamColours[Team];
  number?: number | null;
  nickname?: string | null;
  /** Laid out at this size rather than transformed, so the number stays crisp (owner, 2026-09-30). */
  scale?: number;
}) {
  const colours = TEAM_COLOUR_STYLE[colour];
  return (
    <View aria-hidden style={[styles.jersey, { width: 38 * scale, height: 33 * scale }]}>
      <Image source={JERSEY_ART[colour] as never} style={styles.art} contentFit="contain" />
      {nickname?.trim() ? (
        <ThemedText
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.nickname, { color: colours.number, top: 5 * scale, fontSize: 3.8 * scale, lineHeight: 5 * scale }]}>
          {nickname.trim().toUpperCase()}
        </ThemedText>
      ) : null}
      {number !== null && number !== undefined && (
        <ThemedText style={[styles.number, { color: colours.number, fontSize: 13 * scale, lineHeight: 16 * scale, marginTop: 2 * scale }]}>
          {number}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  jersey: { width: 38, height: 33, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  art: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  nickname: { position: 'absolute', width: '58%', textAlign: 'center', fontWeight: '800' },
  // Sits on the back of the shirt: below the collar, above the hem.
  number: { fontSize: 13, lineHeight: 16, fontWeight: '800', marginTop: 2 },
});
