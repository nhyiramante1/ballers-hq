import type { ReactElement } from 'react';
import { ScrollView } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#000000', warning: '#ffff00', onWarning: '#000000', divider: '#222222' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await import('react-native');
  return { SafeAreaView: View };
});

// CV-123. `Screen` now asks whether a theme choice would persist before reserving chrome for
// the control. These suites call the component function directly rather than through a
// renderer, so a real `useContext` has no dispatcher — same reason `use-theme` is mocked above.
const themePreference = { ready: true, persists: true };
vi.mock('@/providers/theme-preference-provider', () => ({
  useThemePreference: () => themePreference,
}));
vi.mock('@/components/ui/theme-toggle', () => ({ ThemeToggle: 'theme-toggle' }));

import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Screen } from './screen';

type TestElement = ReactElement<{ children?: unknown; scrollEnabled?: boolean }>;

function findByType(node: unknown, type: unknown): TestElement | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByType(child, type);
      if (found) return found;
    }
    return null;
  }
  if (node === null || typeof node !== 'object') return null;
  const element = node as TestElement;
  if (element.type === type) return element;
  return findByType(element.props?.children, type);
}

describe('Screen scroll ownership', () => {
  it('forwards a temporary scroll lock to its native ScrollView', () => {
    const output = Screen({ children: 'lineup editor', scrollEnabled: false });
    const scrollView = findByType(output, ScrollView);

    expect(scrollView).not.toBeNull();
    expect(scrollView?.props.scrollEnabled).toBe(false);
  });

  it('keeps ordinary screens scrollable by default', () => {
    const output = Screen({ children: 'ordinary screen' });
    expect(findByType(output, ScrollView)?.props.scrollEnabled).toBe(true);
  });
});

/**
 * **CV-123 — the phone's only route to the theme control.** `ThemeToggle` was mounted in
 * `app-tabs.web.tsx` and `account.tsx` only, and React Native never resolves a `.web.tsx` on a
 * device, so a phone had no header-level control at all.
 *
 * The pair below is the point: it must appear **and** it must be absent when a choice would not
 * survive a restart, because `ThemeToggle` self-hides in that case and an unconditional mount
 * would reserve empty chrome on all twenty screens that use `Screen`.
 */
describe('CV-123 — the theme control rides in the screen header', () => {
  it('mounts the toggle when a theme choice would persist', () => {
    themePreference.ready = true;
    themePreference.persists = true;

    expect(findByType(Screen({ children: 'any screen' }), ThemeToggle)).not.toBeNull();
  });

  it('reserves no chrome when the preference cannot persist', () => {
    themePreference.ready = true;
    themePreference.persists = false;

    expect(findByType(Screen({ children: 'any screen' }), ThemeToggle)).toBeNull();

    themePreference.persists = true;
  });

  it('reserves no chrome before the stored preference has been read', () => {
    themePreference.ready = false;

    expect(findByType(Screen({ children: 'any screen' }), ThemeToggle)).toBeNull();

    themePreference.ready = true;
  });
});
