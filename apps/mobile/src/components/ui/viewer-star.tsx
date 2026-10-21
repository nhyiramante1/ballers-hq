import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';

/** The same yellow "you" badge on a lineup shirt and beside a ranking name. */
export function ViewerStar({ size = 15, style, decorative = false, testID }: {
  size?: number; style?: StyleProp<ViewStyle>; decorative?: boolean; testID?: string;
}) {
  return <View testID={testID} accessibilityLabel={decorative ? undefined : 'You'}
    aria-hidden={decorative || undefined}
    accessible={decorative ? false : undefined} accessibilityElementsHidden={decorative}
    importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
    style={[styles.badge, { width: size, height: size, borderRadius: size * 8 / 15 }, style]}>
    {/* Line box = the badge's inner box (border excluded) so the glyph centres in the circle (owner, 10-21). */}
    <ThemedText style={[styles.star, { fontSize: size * 9 / 15, lineHeight: size - 2, width: size - 2, height: size - 2 }]}>★</ThemedText>
  </View>;
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', flexShrink: 0, backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  star: { color: '#765d00', fontWeight: '900', textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, letterSpacing: 0, padding: 0 },
});
