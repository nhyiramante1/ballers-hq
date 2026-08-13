import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor, TypeScale } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'scoreboard'
    | 'section'
    | 'label'
    | 'caption'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'scoreboard' && styles.scoreboard,
        type === 'section' && styles.section,
        type === 'label' && styles.label,
        type === 'caption' && styles.caption,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        type === 'linkPrimary' && styles.linkPrimary,
        type === 'code' && styles.code,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: TypeScale.body,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: TypeScale.title,
    fontWeight: 800,
    lineHeight: 42,
  },
  scoreboard: {
    fontFamily: Fonts.mono,
    fontSize: TypeScale.scoreboard,
    fontWeight: 900,
    // 72, not 68. At weight 900 the mono face reports 71pt of line content for a 64pt
    // size, so 68 clipped the digits by 3 — measured on the running app, where the
    // confirmed count and the rating are the largest things the app ever draws and the
    // whole point of a scoreboard number is that it reads at a glance.
    //
    // CV-5 removed a screen-level override of this value, which took the clip from 5pt
    // to 3. The remaining 3 was this number being tight rather than the screen's fault.
    lineHeight: 72,
    letterSpacing: -3,
  },
  section: {
    fontSize: TypeScale.section,
    lineHeight: 30,
    fontWeight: 800,
  },
  label: {
    fontSize: TypeScale.label,
    lineHeight: 18,
    fontWeight: 800,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  caption: {
    fontSize: TypeScale.caption,
    lineHeight: 15,
    fontWeight: 700,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
