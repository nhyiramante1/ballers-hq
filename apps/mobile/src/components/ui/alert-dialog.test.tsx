import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-blur` reads `__DEV__` at module load, like `expo-image` and `expo-symbols` before it, so a
 * suite that imports the dialog fails at collection rather than in a test. Same idiom as the others.
 */
vi.mock('expo-blur', () => ({ BlurView: function BlurView() { return null; } }));

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    background: '#0f1612',
    backgroundElement: '#111',
    backgroundSelected: '#35403b',
    border: '#333',
    primary: '#0f0',
    danger: '#f33',
    text: '#fff',
    textSecondary: '#aaa',
    warning: '#fc0',
  }),
}));

import { BlurView } from 'expo-blur';
import { Platform } from 'react-native';

import { AlertDialog } from './alert-dialog';

/** Runs one case as a given platform and puts `Platform.OS` back, whatever happens. */
function asPlatform<T>(os: string, run: () => T): T {
  const original = Object.getOwnPropertyDescriptor(Platform, 'OS');
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  try {
    return run();
  } finally {
    if (original) Object.defineProperty(Platform, 'OS', original);
  }
}

/** Every node in the tree, so a case can ask whether the blur is among them. */
function nodes(node: unknown): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (node === null || typeof node !== 'object') return [];
  const el = element(node);
  return [el, ...nodes(el.props?.children)];
}

type Props = Record<string, unknown>;

function element(node: unknown): ReactElement<Props> {
  return node as ReactElement<Props>;
}

/** Every pressable in the tree, in render order. */
function pressables(node: unknown): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(pressables);
  if (node === null || typeof node !== 'object') return [];
  const el = element(node);
  const here = el.props?.accessibilityRole === 'button' ? [el] : [];
  return [...here, ...pressables(el.props?.children)];
}

function text(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join(' ');
  if (node === null || typeof node !== 'object') return '';
  return text(element(node).props?.children);
}

const dialog = (props: Partial<Parameters<typeof AlertDialog>[0]> = {}) =>
  AlertDialog({ title: 'Title', message: 'Message', ...props });

/** The modal wrapper, which owns the hardware back button. */
const modal = (node: unknown) => element(node);
/** The backdrop, which owns tap-outside-to-close. */
const backdrop = (node: unknown) => element(element(node).props?.children);

describe('AlertDialog', () => {
  /**
   * **Codex OG reverted all three material choices at once and both suites stayed green.** The
   * geometry was pinned because the owner had found that bug on a device; the material — which was
   * the entire point of the change — was not pinned at all. These cases exist so each choice fails
   * on its own.
   */
  describe('material', () => {
    const surfaceOf = (node: unknown) =>
      StyleSheet.flatten(element(backdrop(node).props?.children).props?.style) as Record<string, unknown>;

    it('blurs on iOS, over a translucent raised surface', () => {
      const node = asPlatform('ios', () => dialog());
      const blur = nodes(node).find((el) => el.type === BlurView);
      expect(blur, 'iOS renders no BlurView').toBeDefined();
      expect(blur?.props).toMatchObject({ intensity: 40, tint: 'dark' });
      expect(surfaceOf(node).backgroundColor).toBe('rgba(53, 64, 59, 0.72)');
    });

    it('falls back to the opaque raised surface where blur is unavailable', () => {
      const node = asPlatform('android', () => dialog());
      expect(nodes(node).find((el) => el.type === BlurView), 'Android must not blur').toBeUndefined();
      expect(surfaceOf(node).backgroundColor).toBe('#35403b');
    });

    it('draws the hairlines from the secondary text colour, not the border token', () => {
      const node = dialog({ actions: [
        { label: 'Not now', onPress: () => {} },
        { label: 'Update app', onPress: () => {} },
      ] });
      const hairline = 'rgba(170, 170, 170, 0.22)';
      const rows = nodes(node).map((el) => StyleSheet.flatten(el.props?.style) as Record<string, unknown>);
      expect(rows.some((style) => style?.borderTopColor === hairline), 'the action row separator').toBe(true);
      expect(rows.some((style) => style?.borderLeftColor === hairline), 'the divider between two actions').toBe(true);
      expect(rows.some((style) => style?.borderTopColor === '#333' || style?.borderLeftColor === '#333')).toBe(false);
    });
  });

  /**
   * **The owner measured this one on a device before anybody had tested it.** The row was
   * `{ flex: 1, height: 44 }` for both shapes: with two buttons the row is horizontal, so the flex
   * spread them sideways and the height held. **With one button the row is a column, so `flex: 1`
   * grew it from a zero basis inside a parent sized by its own content, and 44 collapsed to the
   * height of the text.** So the height is pinned for both shapes, and the flex only where it
   * belongs.
   */
  it('gives every action row the platform height, alone or paired', () => {
    const flat = (node: unknown) => StyleSheet.flatten((node as ReactElement<Props>).props?.style);

    const [only] = pressables(dialog({ actions: [{ label: 'Update app', onPress: () => {} }] }).props.children);
    expect(flat(only)).toMatchObject({ minHeight: 44 });
    expect(flat(only)).not.toHaveProperty('flex');

    const paired = pressables(
      dialog({ actions: [
        { label: 'Not now', onPress: () => {} },
        { label: 'Update app', onPress: () => {} },
      ] }).props.children,
    );
    for (const action of paired) {
      expect(flat(action)).toMatchObject({ minHeight: 44, flex: 1 });
    }
  });

  it('offers the actions it was given, in order', () => {
    const output = dialog({
      actions: [
        { label: 'Not now', onPress: vi.fn() },
        { label: 'Update app', onPress: vi.fn(), emphasis: 'preferred' },
      ],
    });

    expect(pressables(output).map((button) => text(button))).toEqual(['Not now', 'Update app']);
  });

  it('calls the action that was pressed', () => {
    const onPress = vi.fn();
    const output = dialog({ actions: [{ label: 'Update app', onPress }] });

    (pressables(output)[0]?.props.onPress as () => void)();

    expect(onPress).toHaveBeenCalledOnce();
  });

  /**
   * **A dialog with nothing to tap is a real state**, not an oversight: when there is no store to
   * send anybody to, the message carries the instructions and a button would only open nothing.
   */
  it('renders no buttons at all when there are no actions', () => {
    expect(pressables(dialog({ actions: [] }))).toEqual([]);
  });

  it('shows the title and message', () => {
    const output = dialog({ title: 'Update to continue', message: 'This version is too old.' });

    expect(text(output)).toContain('Update to continue');
    expect(text(output)).toContain('This version is too old.');
  });

  /**
   * **The two ways out that no visible control advertises.** A caller that says a dialog cannot be
   * dismissed is relying on both of these being refused, and neither leaves a trace in the layout
   * if it silently starts working again.
   */
  describe('when it cannot be dismissed', () => {
    it('ignores the hardware back button', () => {
      const onDismiss = vi.fn();
      const output = dialog({ dismissible: false, onDismiss });

      (modal(output).props.onRequestClose as () => void)();

      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('does not close when the backdrop is tapped', () => {
      const onDismiss = vi.fn();
      const output = dialog({ dismissible: false, onDismiss });

      const press = backdrop(output).props.onPress as (() => void) | undefined;
      press?.();

      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  describe('when it can be dismissed', () => {
    it('closes on the hardware back button', () => {
      const onDismiss = vi.fn();
      const output = dialog({ dismissible: true, onDismiss });

      (modal(output).props.onRequestClose as () => void)();

      expect(onDismiss).toHaveBeenCalledOnce();
    });

    it('closes when the backdrop is tapped', () => {
      const onDismiss = vi.fn();
      const output = dialog({ dismissible: true, onDismiss });

      (backdrop(output).props.onPress as () => void)();

      expect(onDismiss).toHaveBeenCalledOnce();
    });
  });
});
