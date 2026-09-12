import { createMockApi } from '@campus-ball/shared/mock';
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

    expect(markup).toContain('LAST CONTROL');
    expect(BottomTabInset).toBe(50);
    // React Native Web emits numeric layout as an atomic class. The component-level test pins
    // this value to BottomTabInset; this real render proves that padding survives composition.
    expect(markup).toMatch(/\br-paddingBottom-[^ "<]+/);
  });
});
