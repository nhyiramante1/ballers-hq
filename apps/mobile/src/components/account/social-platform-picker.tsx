import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SOCIAL_PLATFORM_OPTIONS, type NamedSocialPlatform } from '@/view-models/social-platform';

/**
 * Generic symbols, not the platforms' logos — owner, 2026-09-28, "icons would be good if that is not
 * a copyright issue". Brand marks come with their owners' usage rules and artwork; a chat bubble, a
 * camera, an at-sign and a link say the same thing without borrowing anyone's trademark.
 */
const PLATFORM_ICONS = {
  snapchat: { ios: 'bubble.left.fill', android: 'chat_bubble', web: 'chat_bubble' },
  instagram: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
  x: { ios: 'at', android: 'alternate_email', web: 'alternate_email' },
  other: { ios: 'link', android: 'link', web: 'link' },
} as const;

/** One row, four equal segments — the owner's note: the picker should all fit on one line. */
export function SocialPlatformPicker({ value, disabled = false, onChange }: {
  value: NamedSocialPlatform;
  disabled?: boolean;
  onChange: (platform: NamedSocialPlatform) => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Which app is this handle for?"
      style={[styles.track, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {SOCIAL_PLATFORM_OPTIONS.map((option) => {
        const selected = option.value === value;
        const tint = selected ? theme.onPrimary : theme.textSecondary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: theme.primary },
              pressed && !selected && { backgroundColor: theme.backgroundSelected },
            ]}>
            <SymbolView name={PLATFORM_ICONS[option.value]} size={18} weight="semibold" tintColor={tint} />
            <ThemedText type="smallBold" numberOfLines={1} style={{ color: tint }}>{option.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderWidth: 1, borderRadius: Radius.md, padding: 3, gap: 3 },
  segment: {
    flex: 1,
    minHeight: MinTouchTarget + 8,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.one,
  },
});
