import type { ReactElement } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#000000', warning: '#ffff00', onWarning: '#000000', divider: '#222222' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
let wideWeb = false;
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => wideWeb }));
let tabBarOwnsTheme = false;
vi.mock('@/hooks/wide-tab-bar-context', () => ({ useWideTabBarOwnsTheme: () => tabBarOwnsTheme }));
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
import { BottomTabInset } from '@/constants/theme';
import { Screen } from './screen';

type StyleEntry = {
  alignSelf?: string;
  justifyContent?: string;
  paddingBottom?: number;
  position?: string;
  width?: string | number;
} | undefined;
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

function countByType(node: unknown, type: unknown): number {
  if (Array.isArray(node)) return node.reduce((total, child) => total + countByType(child, type), 0);
  if (node === null || typeof node !== 'object') return 0;
  const element = node as TestElement;
  return (element.type === type ? 1 : 0) + countByType(element.props?.children, type);
}

function containsText(node: unknown, text: string): boolean {
  if (Array.isArray(node)) return node.some((child) => containsText(child, text));
  if (node === text) return true;
  if (node === null || typeof node !== 'object') return false;
  return containsText((node as TestElement).props?.children, text);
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
  const children = element.props?.children;
  if (Array.isArray(children) && children.some((child) => {
    return child !== null && typeof child === 'object' && (child as TestElement).type === type;
  })) {
    return element as ReactElement<{ style?: unknown }>;
  }
  if (findByType(children, type) !== null && !Array.isArray(children)) {
    const direct = children as TestElement | undefined;
    if (direct?.type === type) return element as ReactElement<{ style?: unknown }>;
  }
  return findParentOf(children, type);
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

  it('hands a page’s scroll handlers to its scroll view (pull-to-refresh)', () => {
    const onScrollEndDrag = () => {};
    const scrollView = findByType(Screen({ children: 'home', scrollProps: { onScrollEndDrag, scrollEventThrottle: 16 } }), ScrollView) as ReactElement<{
      onScrollEndDrag?: unknown;
      scrollEventThrottle?: number;
    }> | null;
    expect(scrollView?.props.onScrollEndDrag).toBe(onScrollEndDrag);
    expect(scrollView?.props.scrollEventThrottle).toBe(16);
  });

  it('connects recovery to the actual ScrollView ref, geometry and gesture endpoints', () => {
    const scrollRef = { current: null };
    const handler = vi.fn();
    const scrollProps = { onLayout: handler, onContentSizeChange: handler, onScrollBeginDrag: handler,
      onMomentumScrollEnd: handler, onTouchCancel: handler };
    const output = findByType(Screen({ children: 'home', scrollRef, scrollProps }), ScrollView);
    expect(output?.props).toMatchObject({ ...scrollProps, ref: scrollRef });
  });

  it('starts a fresh scroll view at the top when the page says its content changed', () => {
    // Owner, 2026-09-28: a shorter squad list left iOS scrolled past the end — a blank white screen.
    expect(findByType(Screen({ children: 'squad', scrollResetKey: 'a:members' }), ScrollView)?.key).toBe('a:members');
    expect(findByType(Screen({ children: 'squad', scrollResetKey: 'b:members' }), ScrollView)?.key).toBe('b:members');
  });

  it('lets a button take the first tap while the keyboard is up', () => {
    // Owner, 2026-09-25: the default spent the first tap closing the keyboard, so every form button
    // needed two. `handled` gives the tap to a control that wants it.
    const scrollView = findByType(Screen({ children: 'a form' }), ScrollView) as ReactElement<{
      keyboardShouldPersistTaps?: string;
    }> | null;
    expect(scrollView?.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('keeps the field being typed in above the keyboard', () => {
    // Owner, 2026-09-25: "Start a squad" sat behind the keyboard on build 19. Every input in the
    // app renders inside this ScrollView, so this one prop is what moves them clear of it on iOS.
    // What the keyboard then looks like is device-verified, not provable here.
    const scrollView = findByType(Screen({ children: 'a form' }), ScrollView) as ReactElement<{
      automaticallyAdjustKeyboardInsets?: boolean;
    }> | null;
    expect(scrollView?.props.automaticallyAdjustKeyboardInsets).toBe(true);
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
describe('CV-123 — the theme control remains reachable from shared screen content', () => {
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
 * **CV-140 — the chrome stopped costing a band at each end.**
 *
 * What a suite can prove is the wiring: which edges `SafeAreaView` pads and where trailing
 * clearance belongs. CV-194 separately owns the theme control's new in-flow placement.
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

  it('reserves trailing scroll range for the floating tab bar', () => {
    // Native tabs adjust the viewport, but device evidence showed the final control still could
    // not scroll clear of the bar. The clearance belongs to the content container, not the safe
    // area, so it creates reachable trailing range without shortening the ScrollView frame.
    const scrollView = findByType(Screen({ children: 'any screen' }), ScrollView);
    const container = StyleSheet.flatten(scrollView?.props.contentContainerStyle) as StyleEntry;

    // The floating bar sits above the home indicator, so clearing it takes both. A flat
    // `BottomTabInset` left the last control a home indicator short of reachable — the owner saw it
    // on build 19, where dragging revealed the Account button and letting go hid it again.
    expect(container?.paddingBottom).toBe(BottomTabInset + 34);
  });

  it('pays the bottom inset itself when there is no scroll view to adjust', () => {
    // Searched by style rather than by node: `SafeAreaView` is mocked as a plain `View` above, so
    // "the first View" is the safe area, not the content.
    const inset = (style: StyleEntry) => style?.paddingBottom === 34;

    expect(collectStyles(Screen({ children: 'fixed screen', scroll: false })).some(inset)).toBe(true);
    expect(collectStyles(Screen({ children: 'scrolling screen' })).some(inset)).toBe(false);
  });
});

describe('CV-194 — the theme control starts the content flow', () => {
  it('lives only inside scrollable content, never in the pinned header', () => {
    const output = Screen({ children: 'body', pinnedHeader: 'header' });
    const scrollView = findByType(output, ScrollView);

    expect(countByType(output, ThemeToggle)).toBe(1);
    expect(countByType(scrollView, ThemeToggle)).toBe(1);
  });

  it('aligns right without absolute positioning', () => {
    const output = Screen({ children: 'body' });
    const wrapper = findParentOf(output, ThemeToggle);
    const style = StyleSheet.flatten(wrapper?.props.style) as StyleEntry;

    expect(style?.width).toBe('100%');
    expect(style?.justifyContent).toBe('space-between');
    expect(style?.position).not.toBe('absolute');
  });

  it('offers a compact leading-control slot beside the theme toggle', () => {
    const output = Screen({ children: 'body', leadingControl: 'squad views' });
    const wrapper = findParentOf(output, ThemeToggle);

    expect(containsText(wrapper, 'squad views')).toBe(true);
    expect(findByType(wrapper, ThemeToggle)).not.toBeNull();
  });

  it('shares the theme row with the page header while allowing its name to shrink', () => {
    const output = Screen({ children: 'body', leadingControl: 'BALLERS HQ · Marcus Hale · NEW MATCH' });
    const wrapper = findParentOf(output, ThemeToggle);
    expect(containsText(wrapper, 'BALLERS HQ · Marcus Hale · NEW MATCH')).toBe(true);
    const styles = collectStyles(wrapper);
    expect(styles).toContainEqual({ flex: 1, minWidth: 0 });
    expect(countByType(output, ThemeToggle)).toBe(1);
  });

  it('renders before the screen body', () => {
    const scrollView = findByType(Screen({ children: 'body' }), ScrollView);
    const content = scrollView?.props.children as TestElement;
    const items = content.props.children as unknown[];

    expect(findByType(items[0], ThemeToggle)).not.toBeNull();
    expect(items[1]).toBe('body');
  });

  it('keeps the control off a screen that is only waiting', () => {
    // Owner, 2026-09-22: the toggle showed on the loading screen, before there was a page to
    // theme, and then moved as the real content arrived.
    themePreference.ready = true;
    themePreference.persists = true;

    expect(findByType(Screen({ children: 'loading…', placeholder: true }), ThemeToggle)).toBeNull();
    expect(findByType(Screen({ children: 'loaded' }), ThemeToggle)).not.toBeNull();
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

describe('web-wide shell composition', () => {
  it('keeps narrow web on the existing content and theme-control path', () => {
    wideWeb = false;
    const output = Screen({ children: 'home', wideLayout: true, wideContext: 'desktop context' });

    expect(findByType(output, ThemeToggle)).not.toBeNull();
    expect(containsText(output, 'desktop context')).toBe(false);
  });

  it('moves the theme control to the wide top bar and mounts the context rail', () => {
    wideWeb = true;
    tabBarOwnsTheme = true;
    const output = Screen({ children: 'home', wideLayout: true, wideContext: 'desktop context' });

    expect(findByType(output, ThemeToggle)).toBeNull();
    expect(containsText(output, 'desktop context')).toBe(true);

    wideWeb = false;
    tabBarOwnsTheme = false;
  });

  /** Review of slice 2: the match screen's pinned back button lined up with a phone column, not the shell. */
  it('widens the pinned header to the shell on a wide screen that uses the wide layout', () => {
    wideWeb = true;
    const wide = JSON.stringify(Screen({ children: 'match', pinnedHeader: 'back', wideLayout: true }));
    wideWeb = false;
    const narrow = JSON.stringify(Screen({ children: 'match', pinnedHeader: 'back', wideLayout: true }));
    // Twice for the content shell (row and main column), once more for the pinned header.
    expect(wide.match(/"maxWidth":1220/g)).toHaveLength(3);
    expect(narrow).not.toContain('"maxWidth":1220');
  });

  /** A match, Account, Create: stack screens are not under the wide tab bar, so they keep their own. */
  it('keeps the theme control on a wide screen the tab bar does not cover', () => {
    wideWeb = true;
    tabBarOwnsTheme = false;
    expect(findByType(Screen({ children: 'match' }), ThemeToggle)).not.toBeNull();
    wideWeb = false;
  });
});
