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
  /**
   * **The clearance is the bar plus the inset it floats above — owner, 2026-09-23.** On build 19 the
   * Account button appeared while dragging and hid again when released: the reserved range was the
   * bar's own height alone, leaving the last control a home indicator short of reachable.
   *
   * **This assertion changed shape with the fix, and that is the point.** The padding now depends on
   * a runtime inset, so it is written at the call site, and React Native Web emits it as an inline
   * style rather than the atomic class this suite used to match. Reading the number keeps the test
   * about the reserved distance rather than about how the renderer spells it.
   */
  it('reserves the tab bar and the inset beneath it after the final screen child', () => {
    const markup = renderStaticScreen(BottomControlProbe, { api: createMockApi() });

    expect(markup).toContain('LAST CONTROL');
    const reserved = [...markup.matchAll(/padding-bottom:(\d+)px/g)].map((match) => Number(match[1]));
    expect(reserved.length).toBeGreaterThan(0);
    // This harness renders with no safe-area inset, so the bar's own height is the whole clearance
    // here. `screen.test.tsx` covers the arithmetic with a device-shaped inset.
    expect(reserved).toContain(BottomTabInset);
  });
});
