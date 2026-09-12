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
