import { createMockApi } from '@campus-ball/shared/mock';
import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: {
      ...actual.Platform,
      OS: 'ios',
      select: <Value,>(values: { ios?: Value; default?: Value }) => values.ios ?? values.default,
    },
  };
});

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ background: '#101713', warning: '#f0b429', onWarning: '#101713', divider: '#26332b' }),
}));
vi.mock('@/providers/theme-preference-provider', () => ({
  useThemePreference: () => ({ ready: true, persists: false }),
}));
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});

import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';
import { BottomTabInset } from '@/constants/theme';
import { renderStaticScreen } from '@/test-support/screen-render';

function BottomControlProbe() {
  return (
    <Screen>
      <ThemedText>LAST CONTROL</ThemedText>
    </Screen>
  );
}

describe('CV-193 — shared tab-bar clearance', () => {
  it('renders an iOS tab-height after the final screen child', () => {
    const markup = renderStaticScreen(BottomControlProbe, { api: createMockApi() });
    const expectedStyle = StyleSheet.create({ clearance: { paddingBottom: BottomTabInset } });
    const expectedMarkup = renderToStaticMarkup(
      <View style={expectedStyle.clearance}><ThemedText>EXPECTED CLEARANCE</ThemedText></View>,
    );
    const expectedPaddingClass = expectedMarkup.match(/\br-paddingBottom-[^ "<]+/)?.[0];

    expect(markup).toContain('LAST CONTROL');
    expect(expectedPaddingClass).toBeDefined();
    // React Native Web emits numeric layout as an atomic class. Comparing the real Screen to a
    // probe rendered with the token rejects both missing padding and a smaller arbitrary value.
    expect(markup).toContain(expectedPaddingClass);
  });
});
