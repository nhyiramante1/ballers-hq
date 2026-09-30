import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import turfDark from '@/assets/images/pitch-turf-dark.webp';
import turfLight from '@/assets/images/pitch-turf-light.webp';
import { useThemePreference } from '@/providers/theme-preference-provider';

/** The pitch green behind the turf photograph while it loads. */
export const FLAT_PITCH_COLOUR = '#174a2b';
const LINE = 'rgba(245, 247, 239, 0.64)';

/**
 * **The top-down pitch: turf and markings, filling its box.** Extracted from `formation-pitch` on
 * 2026-09-30 so the one-side pitch can draw flat too (owner: "an option to have the regular non
 * slanted pitch view") without importing the editor's gesture handling. One surface, both pitches.
 *
 * **Real turf behind the markings — 2026-08-26.** A photograph of mown grass at 68:105; the lines stay
 * vector on top because marker percentages assume a true top-down pitch.
 */
export function FlatPitchSurface() {
  const { mode } = useThemePreference();
  return (
    <View style={styles.surface} pointerEvents="none">
      <Image
        source={(mode === 'dark' ? turfDark : turfLight) as never}
        style={styles.turf}
        contentFit="cover"
        transition={0}
      />
      <PitchMarkings />
    </View>
  );
}

function PitchMarkings() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.outerLine} />
      <View style={styles.halfway} />
      <View style={styles.centreCircle} />
      <View style={styles.centreSpot} />
      <View style={[styles.penaltyBox, styles.topBox]} />
      <View style={[styles.goalBox, styles.topGoalBox]} />
      <View style={[styles.penaltySpot, styles.topPenaltySpot]} />
      <View style={[styles.penaltyBox, styles.bottomBox]} />
      <View style={[styles.goalBox, styles.bottomGoalBox]} />
      <View style={[styles.penaltySpot, styles.bottomPenaltySpot]} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Behind the markings and the markers, filling the pitch box exactly.
  turf: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  surface: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  outerLine: { position: 'absolute', inset: 8, borderWidth: 1.5, borderColor: LINE },
  halfway: { position: 'absolute', left: 8, right: 8, top: '50%', borderTopWidth: 1.5, borderColor: LINE },
  centreCircle: {
    position: 'absolute',
    width: 76,
    height: 76,
    left: '50%',
    top: '50%',
    marginLeft: -38,
    marginTop: -38,
    borderWidth: 1.5,
    borderRadius: 38,
    borderColor: LINE,
  },
  centreSpot: { position: 'absolute', width: 5, height: 5, left: '50%', top: '50%', marginLeft: -2.5, marginTop: -2.5, borderRadius: 3, backgroundColor: LINE },
  penaltyBox: { position: 'absolute', width: '62%', height: '17%', left: '19%', borderWidth: 1.5, borderColor: LINE },
  goalBox: { position: 'absolute', width: '32%', height: '7%', left: '34%', borderWidth: 1.5, borderColor: LINE },
  topBox: { top: 8, borderTopWidth: 0 },
  topGoalBox: { top: 8, borderTopWidth: 0 },
  bottomBox: { bottom: 8, borderBottomWidth: 0 },
  bottomGoalBox: { bottom: 8, borderBottomWidth: 0 },
  penaltySpot: { position: 'absolute', width: 5, height: 5, left: '50%', marginLeft: -2.5, borderRadius: 3, backgroundColor: LINE },
  topPenaltySpot: { top: '12%' },
  bottomPenaltySpot: { bottom: '12%' },
});
