import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useThemePreference } from '@/providers/theme-preference-provider';
import { angledPitchDrawing, type DrawnSegment, type DrawnStripe } from '@/view-models/angled-pitch';

/**
 * **The angled pitch, drawn from the same projection its players stand on — owner, 2026-09-14.**
 *
 * The first angled pitch tilted a photograph with a CSS perspective transform and positioned the
 * players with `angledPoint`. Those are two different projections, so they disagreed: the striker
 * stood above the far goal line, and the tilted rectangle left a band of empty green above the
 * pitch. **Every line and stripe here comes from `angledPitchDrawing`**, which projects pitch
 * coordinates through `angledPoint` — so a marker, a drop band and the paint under them cannot drift.
 *
 * Plain views rather than an SVG dependency: stripes are trapezoids (the border trick) and lines are
 * rotated hairlines, both of which render identically on native and web. It needs its own measured
 * size to rotate a line, so it draws nothing until laid out; the frame behind it is already turf.
 */
export function AngledPitchSurface() {
  const dark = useThemePreference().mode === 'dark';
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const drawing = size ? angledPitchDrawing(size.width, size.height) : null;
  // One flat slate surface, as in the owner's reference; slightly lifted in light mode so it is not a hole.
  const surface = dark ? '#23292d' : '#2c3438';
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (!size || size.width !== width || size.height !== height) setSize({ width, height });
      }}>
      {drawing?.stripes.map((stripe, index) => (
        <Stripe key={`s${index}`} stripe={stripe} colour={surface} />
      ))}
      {drawing?.segments.map((segment, index) => <Segment key={`l${index}`} segment={segment} />)}
      {drawing?.spots.map((spot, index) => (
        <View key={`p${index}`} style={[styles.spot, { left: spot.x - 2, top: spot.y - 2 }]} />
      ))}
    </View>
  );
}

function Stripe({ stripe, colour }: { stripe: DrawnStripe; colour: string }) {
  const inset = (stripe.bottomWidth - stripe.topWidth) / 2;
  return (
    <View
      style={{
        position: 'absolute',
        top: stripe.top,
        left: stripe.centreX - stripe.bottomWidth / 2,
        width: stripe.bottomWidth,
        height: 0,
        borderBottomWidth: stripe.height,
        borderBottomColor: colour,
        borderLeftWidth: inset,
        borderRightWidth: inset,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
      }}
    />
  );
}

function Segment({ segment }: { segment: DrawnSegment }) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  // A hair longer than the chord, so the circle's short segments meet instead of reading dashed.
  const length = Math.hypot(dx, dy) + 1;
  return (
    <View
      style={[
        styles.line,
        {
          width: length,
          left: (segment.x1 + segment.x2) / 2 - length / 2,
          top: (segment.y1 + segment.y2) / 2 - LINE_WIDTH / 2,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        },
      ]}
    />
  );
}

const LINE_WIDTH = 1.25;
const LINE = 'rgba(226, 232, 236, 0.55)';

const styles = StyleSheet.create({
  line: { position: 'absolute', height: LINE_WIDTH, backgroundColor: LINE },
  spot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: LINE },
});
