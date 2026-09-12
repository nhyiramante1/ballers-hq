import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (props: unknown) => ({ type: 'safe-area-view', props }),
}));
vi.mock('@/lib/client-build', () => ({
  CLIENT_BUILD: 19,
  fetchClientBuildPolicy: vi.fn(),
}));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    background: '#000',
    backgroundElement: '#111',
    border: '#333',
    primary: '#0f0',
    onPrimary: '#000',
    text: '#fff',
    textSecondary: '#aaa',
    warning: '#fc0',
    onWarning: '#000',
  }),
}));

import { ClientUpdateGateScreen } from './client-update-gate';

type Button = ReactElement<{ label: string; tone?: string; onPress: () => void }>;

function buttons(node: unknown): Button[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ label?: string; children?: unknown }>;
  if (typeof element.props?.label === 'string') return [element as Button];
  return buttons(element.props?.children);
}

/** Elements the screen marks as an alert, which is how a failure announces itself. */
function alerts(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(alerts);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ accessibilityRole?: string; children?: unknown }>;
  const here = element.props?.accessibilityRole === 'alert' ? [text(element)] : [];
  return [...here, ...alerts(element.props?.children)];
}

function text(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join(' ');
  if (node === null || typeof node !== 'object') return '';
  return text((node as ReactElement<{ children?: unknown }>).props?.children);
}

describe('ClientUpdateGateScreen', () => {
  it('renders an inescapable minimum-build block with one working update action', () => {
    const onUpdate = vi.fn();
    const output = ClientUpdateGateScreen({
      gate: 'blocked',
      updateUrl: 'https://apps.apple.com/app/id123',
      onUpdate,
      onDismiss: vi.fn(),
    });

    const actions = buttons(output);
    expect(text(output)).toContain('Update Calvin Ballers to continue');
    expect(actions.map((action) => action.props.label)).toEqual(['Update app']);
    actions[0]?.props.onPress();
    expect(onUpdate).toHaveBeenCalledOnce();
  });

  it('renders the recommended-build nudge with update and this-open dismissal', () => {
    const onDismiss = vi.fn();
    const output = ClientUpdateGateScreen({
      gate: 'nudge',
      updateUrl: 'https://apps.apple.com/app/id123',
      onUpdate: vi.fn(),
      onDismiss,
    });

    const actions = buttons(output);
    expect(text(output)).toContain('A newer Calvin Ballers is ready');
    expect(actions.map((action) => [action.props.label, action.props.tone])).toEqual([
      ['Update app', undefined],
      ['Not now', 'secondary'],
    ]);
    actions[1]?.props.onPress();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('gives manual store instructions instead of a dead update button', () => {
    const output = ClientUpdateGateScreen({
      gate: 'blocked',
      updateUrl: null,
      onUpdate: vi.fn(),
      onDismiss: vi.fn(),
    });

    expect(text(output)).toContain('search for');
    expect(text(output)).toContain('Calvin Ballers');
    expect(buttons(output)).toEqual([]);
  });
});

/**
 * **Two of the five things a redesign may not drop had no test at all.**
 *
 * The board's note listed five invariants and said each was pinned. Inventorying the assertions
 * rather than reading the list found otherwise: the dismissal-lasts-one-open rule and the
 * no-link-no-button rule are covered above and in the view-model, but **the hardware back path and
 * the failed-store-open alert were not asserted anywhere.** Both survive only by the current
 * markup's good manners, which is exactly what a presentation change is free to rewrite.
 *
 * These are written against the component as inherited, before any redesign, so they describe
 * behaviour that already exists rather than behaviour I am about to introduce.
 */
describe('ClientUpdateGateScreen, the parts a redesign could quietly drop', () => {
  const screen = (props: Partial<Parameters<typeof ClientUpdateGateScreen>[0]> = {}) =>
    ClientUpdateGateScreen({
      gate: 'blocked',
      updateUrl: 'https://apps.apple.com/app/id123',
      onUpdate: vi.fn(),
      onDismiss: vi.fn(),
      ...props,
    });

  /**
   * **A block with a back door is not a block.** Android's hardware back reaches the modal through
   * `onRequestClose`, which no control on the screen reveals — so nothing about the visible design
   * would betray losing this.
   */
  it('ignores the hardware back button while blocked', () => {
    const onDismiss = vi.fn();
    const output = screen({ gate: 'blocked', onDismiss }) as ReactElement<{
      onRequestClose?: () => void;
    }>;

    output.props.onRequestClose?.();

    expect(onDismiss).not.toHaveBeenCalled();
  });

  /** The nudge is dismissable, and back is a legitimate way to do it. */
  it('lets the hardware back button dismiss a nudge', () => {
    const onDismiss = vi.fn();
    const output = screen({ gate: 'nudge', onDismiss }) as ReactElement<{
      onRequestClose?: () => void;
    }>;

    output.props.onRequestClose?.();

    expect(onDismiss).toHaveBeenCalledOnce();
  });

  /**
   * **A store that refuses to open has to say so where it happened.** The person is on a screen
   * they cannot leave; a failure that only logs leaves them tapping a button that appears to do
   * nothing.
   */
  it('announces a failed store open as an alert, on the same screen', () => {
    const output = screen({
      updateError: 'Could not open the app store. Search for Calvin Ballers on your device.',
    });

    expect(alerts(output).join(' ')).toContain('Could not open the app store');
  });

  /** And the failure must not become an exit: still blocked, still one action. */
  it('stays blocked after a failed store open', () => {
    const output = screen({ updateError: 'Could not open the app store.' });

    expect(text(output)).toContain('Update Calvin Ballers to continue');
    expect(buttons(output).map((action) => action.props.label)).toEqual(['Update app']);
  });
});
