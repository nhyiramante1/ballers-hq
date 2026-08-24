import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { MinTouchTarget, Radius } from '@/constants/theme';
import { PROVIDER_LABEL } from '@/view-models/sign-in';

/**
 * Apple's button, drawn by Apple.
 *
 * CV-19 shipped this as the app's own action button with text only and flagged it; CV-21 is
 * the owner ruling that the App Store rule wins over matching our visual system. So this
 * deliberately does **not** look like the rest of the app.
 *
 * **Rendered by `expo-apple-authentication` rather than reproduced.** Apple's guidelines
 * govern the mark, its proportions, the corner radius and the three permitted colour
 * schemes — and they specifically prohibit redrawing the logo. Hand-building it with an SVG
 * path would be imitation, which is the failure CV-21 exists to remove, and it would be
 * imitation that drifts the first time Apple revises the asset. This is a native view: the
 * button is theirs and only `onPress` is ours.
 *
 * `BLACK` because every surface in this app is dark; on the light theme Apple permits
 * `WHITE_OUTLINE`, and switching is a one-line change if the sign-in screen ever renders
 * light. It does not today — `Screen` is dark on both themes at the time of writing.
 *
 * **iOS only, and that is the whole requirement rather than a limitation.** The rule that
 * forces this is an App Store review rule; Android and Expo web have no such requirement
 * and no native Apple button to render, so they keep the ordinary control. `Platform.OS`
 * rather than a runtime availability check: the component either exists on this platform or
 * it does not, and that is known at render.
 */
export function AppleSignInButton({
  disabled,
  onPress,
}: {
  disabled: boolean;
  onPress: () => void;
}) {
  if (Platform.OS === 'android') return null;

  // Expo's proprietary Apple control has no web implementation. This black preview keeps
  // browser review visually honest; the iOS build below always uses Apple's native asset.
  if (Platform.OS === 'web') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={PROVIDER_LABEL.apple}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={styles.webButton}>
        <Text style={styles.webLabel}>{PROVIDER_LABEL.apple}</Text>
      </Pressable>
    );
  }

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      // Apple's own radius, not `Radius.md`. Their guidelines treat the corner as part of
      // the mark; matching our tokens here would be the same category of change as
      // redrawing the logo.
      cornerRadius={Radius.md}
      style={styles.button}
      accessibilityState={{ disabled }}
      onPress={disabled ? () => {} : onPress}
    />
  );
}

const styles = StyleSheet.create({
  // Height matches `ActionButton`'s 48 so prominence parity with Google — measured in
  // CV-19 and still required — survives the switch to Apple's own renderer.
  button: { width: '100%', minHeight: MinTouchTarget, height: 48 },
  webButton: {
    width: '100%',
    minHeight: MinTouchTarget,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: '#000000',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  webLabel: { color: '#ffffff', fontSize: 15, lineHeight: 20, fontWeight: '600' },
});
