import { avatarAccessibility, initialsFor, isDemoAvatarUrl } from '@campus-ball/shared/avatar';
import { Image, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import { demoAvatarSource } from './demo-avatar';

export type AvatarSize = 'sm' | 'md' | 'roster' | 'lg' | 'xl';

const dimensions: Record<AvatarSize, { box: number; type: number }> = {
  sm: { box: 28, type: 11 },
  md: { box: 40, type: 15 },
  roster: { box: 52, type: 18 },
  lg: { box: 72, type: 26 },
  xl: { box: 88, type: 30 },
};

/**
 * A person, beside their name.
 *
 * **Monochrome on purpose.** The conventional identity-hashed colour wheel is not
 * available to us: `DESIGN_DIRECTION.md` locks the palette to one accent plus warning and
 * danger, and in this app colour *means* something — status is carried by it everywhere
 * else. A green circle next to one player and an amber one next to another would read as
 * a judgement about them, which is exactly what the squad screen was redesigned to avoid.
 * So every placeholder is the same neutral, and the initials do the identifying.
 *
 * The photo is not a fallback path — it is the rare one in real data. `avatarUrl` is null for
 * every guest and host-added player, and is normally set only when a provider supplied a picture.
 * The fictional demo is the deliberate exception: its private `demo-avatar:` references resolve
 * to bundled images through `demo-avatar.ts`, so the showcase works offline without teaching the
 * HTTP contract about Metro assets.
 *
 * `nameIsVisible` defaults to true because the overwhelmingly common placement is beside
 * a name. Getting it wrong makes every roster row announce the same person twice.
 */
export function Avatar({
  displayName,
  avatarUrl,
  size = 'md',
  nameIsVisible = true,
}: {
  displayName: string;
  avatarUrl: string | null;
  size?: AvatarSize;
  nameIsVisible?: boolean;
}) {
  const theme = useTheme();
  const { box, type } = dimensions[size];
  const a11y = avatarAccessibility(displayName, nameIsVisible);
  const bundledSource = demoAvatarSource(avatarUrl);

  const shape = {
    width: box,
    height: box,
    borderRadius: box / 2,
    backgroundColor: theme.backgroundSelected,
    borderColor: theme.border,
  } as const;

  return (
    // ARIA props rather than the legacy `accessibilityElementsHidden` /
    // `importantForAccessibility` pair. Those are iOS-only and Android-only respectively
    // and neither emits `aria-hidden` on React Native Web — verified in the DOM, where
    // the first version of this component left every squad row announcing "AB, Andre
    // Boone". `aria-hidden` maps to all three platforms. Role is `img`, the ARIA name —
    // `image` is the legacy `accessibilityRole` spelling and does not typecheck here.
    <View
      style={[styles.circle, shape]}
      aria-hidden={a11y.hidden}
      {...(a11y.hidden ? {} : { role: 'img' as const, 'aria-label': a11y.label })}
    >
      {avatarUrl === null ? (
        <ThemedText themeColor="textSecondary" style={{ fontSize: type, lineHeight: type * 1.2, fontWeight: '700' }}>
          {initialsFor(displayName)}
        </ThemedText>
      ) : bundledSource !== null ? (
        <Image source={bundledSource as never} style={{ width: box, height: box, borderRadius: box / 2 }} />
      ) : isDemoAvatarUrl(avatarUrl) ? (
        /**
         * **CV-159. A demo reference that did not resolve falls back to initials, not to a URI
         * loader.**
         *
         * `demo-avatar:` is a private scheme with no network meaning. When the bundled art was
         * missing this fell through to `<Image source={{ uri: 'demo-avatar:sam-whitaker' }} />` —
         * handing a loader a scheme it cannot fetch, which draws **nothing at all**: no image and
         * no initials, an empty circle. That is the owner's report, and the reason it looked like
         * a dark-mode contrast bug was that a blank circle and unreadable initials are the same
         * picture.
         *
         * The assets were not the problem — all fourteen are 264×264 opaque sRGB webp, and the
         * resolver maps all fourteen. What was missing was any floor under a failed resolve.
         *
         * **Guarded on the prefix, not on enum membership — the merge gate's finding, and it was
         * right.** `demoAvatarFromUrl` returns `null` for an *unrecognised* id, so using it here
         * armed this branch only for a recognised id with no asset — which two compiler
         * guarantees already make impossible — while the case that can actually happen kept
         * falling through to the loader. A guard on the branch that cannot fire is worse than
         * none, because it closes the item.
         */
        <ThemedText themeColor="textSecondary" style={{ fontSize: type, lineHeight: type * 1.2, fontWeight: '700' }}>
          {initialsFor(displayName)}
        </ThemedText>
      ) : (
        <Image source={{ uri: avatarUrl }} style={{ width: box, height: box, borderRadius: box / 2 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1 },
});
