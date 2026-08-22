import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: 'Image' }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  Easing: { linear: 'linear' },
  useAnimatedStyle: () => ({}),
  useSharedValue: () => ({ value: 0 }),
  withRepeat: vi.fn(),
  withTiming: vi.fn(),
}));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#000000' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({
  useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }),
}));
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await import('react-native');
  return { SafeAreaView: View };
});

import { CenteredLoadingScreen, LoadingBall } from './loading-ball';
import { Screen } from './screen';

describe('CenteredLoadingScreen', () => {
  it('owns the initial screen and centres the shared rotating-ball treatment', () => {
    const output = CenteredLoadingScreen({ label: 'Loading squad…' }) as ReactElement<{
      children: ReactElement<{ label: string }>;
      contentStyle: object;
    }>;

    expect(output.type).toBe(Screen);
    expect(StyleSheet.flatten(output.props.contentStyle)).toMatchObject({
      flexGrow: 1,
      justifyContent: 'center',
    });
    expect(output.props.children.type).toBe(LoadingBall);
    expect(output.props.children.props.label).toBe('Loading squad…');
  });
});
