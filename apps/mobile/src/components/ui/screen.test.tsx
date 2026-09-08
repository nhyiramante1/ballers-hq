import type { ReactElement } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#000000', warning: '#ffff00', onWarning: '#000000', divider: '#222222' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await import('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 34, left: 0 }) };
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

type StyleEntry = { paddingRight?: number; paddingBottom?: number; position?: string } | undefined;
type TestElement = ReactElement<{
  children?: unknown;
  scrollEnabled?: boolean;
  contentContainerStyle?: unknown;
  style?: unknown;
}>;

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

/** The element wrapping `type`, which is where positioning lives when the child is a bare mount. */
function findParentOf(node: unknown, type: unknown): ReactElement<{ style?: unknown }> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findParentOf(child, type);
      if (found) return found;
    }
    return null;
  }
  if (node === null || typeof node !== 'object') return null;
  const element = node as TestElement;
  if (findByType(element.props?.children, type) !== null && !Array.isArray(element.props?.children)) {
    const direct = element.props?.children as TestElement | undefined;
    if (direct?.type === type) return element as ReactElement<{ style?: unknown }>;
  }
  return findParentOf(element.props?.children, type);
}

/** Every flattened style entry in the tree, for asserting a reservation exists somewhere in it. */
function collectStyles(node: unknown): StyleEntry[] {
  if (Array.isArray(node)) return node.flatMap(collectStyles);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ style?: unknown; children?: unknown }>;
  const own = element.props?.style;
  const here = Array.isArray(own) ? own : own ? [own] : [];
  return [...(here as StyleEntry[]), ...collectStyles(element.props?.children)];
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

/**
 * **CV-140 — the chrome stopped costing a band at each end, and stopped doubling in modals.**
 *
 * Three separate faults shared one file. What a suite can prove is the wiring: which edges
 * `SafeAreaView` pads, that the control is positioned rather than laid out in flow, that rows
 * reaching into its corner give the corner up, and that a sheet does not repeat it.
 *
 * **What it cannot prove is that any of this looks right**, because `SafeAreaView` is mocked as a
 * plain `View` above and a native tab bar does not exist in this environment at all. The layout
 * itself is device-verified, and the board entry says which parts were checked where.
 */
describe('CV-140 — the screen gives back the band at each end', () => {
  function insetEdges(output: unknown): unknown {
    return (output as ReactElement<{ edges?: unknown }>).props?.edges;
  }

  it('stops padding the bottom edge, so content can reach under the tab bar', () => {
    // The whole bottom fix. Padding here shrinks the ScrollView's frame, and nothing can scroll
    // under a bar the scroll view never reaches.
    expect(insetEdges(Screen({ children: 'any screen' }))).toEqual(['top', 'left', 'right']);
  });

  it('leaves the scrolling path to the platform inset rather than padding it twice', () => {
    // Native tabs already apply automatic content inset adjustment to the first nested scroll
    // view. A paddingBottom here would reserve the bar's height a second time.
    //
    // **Flattened deliberately.** Reading `.paddingBottom` off the prop directly asserts nothing:
    // the obvious regression wraps it in an array, and an array has no such key, so the naive
    // version of this test passed the mutation that adds the padding back.
    const scrollView = findByType(Screen({ children: 'any screen' }), ScrollView);
    const container = scrollView?.props.contentContainerStyle;
    const entries = (Array.isArray(container) ? container : [container]) as StyleEntry[];

    expect(entries.some((entry) => entry?.paddingBottom !== undefined)).toBe(false);
  });

  it('pays the bottom inset itself when there is no scroll view to adjust', () => {
    // Searched by style rather than by node: `SafeAreaView` is mocked as a plain `View` above, so
    // "the first View" is the safe area, not the content.
    const inset = (style: StyleEntry) => style?.paddingBottom === 34;

    expect(collectStyles(Screen({ children: 'fixed screen', scroll: false })).some(inset)).toBe(true);
    expect(collectStyles(Screen({ children: 'scrolling screen' })).some(inset)).toBe(false);
  });

  it('floats the control instead of giving it a row of its own', () => {
    const toggle = findByType(Screen({ children: 'any screen' }), ThemeToggle);
    const wrapper = findParentOf(Screen({ children: 'any screen' }), ThemeToggle);
    const style = StyleSheet.flatten(wrapper?.props.style) as { position?: string; top?: number } | undefined;

    expect(toggle).not.toBeNull();
    expect(style?.position).toBe('absolute');
    expect(style?.top).toBe(47);
  });

  it('gives the floating control its corner back in a pinned header', () => {
    // `match/[id]` lays its header out space-between, so the status pill sits exactly where the
    // control floats. Chrome colliding with chrome is the one overlap that is not intended.
    themePreference.persists = true;
    const output = Screen({ children: 'any screen', pinnedHeader: 'header' });
    const styles = collectStyles(output);

    expect(styles.some((entry) => typeof entry?.paddingRight === 'number')).toBe(true);
  });

  it('does not repeat the control inside a sheet', () => {
    // An iOS modal does not cover the screen, so the presenting screen's control stays visible
    // above it. Two toggles on one screen was the owner's screenshot.
    themePreference.ready = true;
    themePreference.persists = true;

    expect(findByType(Screen({ children: 'create', presentedAsModal: true }), ThemeToggle)).toBeNull();
    expect(findByType(Screen({ children: 'create' }), ThemeToggle)).not.toBeNull();
  });
});
