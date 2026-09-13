import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-blur` reads `__DEV__` at module load, like `expo-image` and `expo-symbols` before it, so a
 * suite that imports the dialog fails at collection rather than in a test. Same idiom as the others.
 */
vi.mock('expo-blur', () => ({ BlurView: () => null }));

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundElement: '#111',
    border: '#333',
    primary: '#0f0',
    danger: '#f33',
    text: '#fff',
    textSecondary: '#aaa',
    warning: '#fc0',
  }),
}));

import { AlertDialog } from './alert-dialog';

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
