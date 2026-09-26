import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const experience = vi.hoisted(() => ({
  browseAsGuest: vi.fn(),
  checkingSession: false,
  retrySession: vi.fn(),
  sessionUnavailable: false,
  useRealAccount: vi.fn(),
}));

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('expo-router', () => ({ router: { replace: vi.fn() } }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: (props: unknown) => ({ type: 'safe-area-view', props }),
}));
vi.mock('@/components/ui/loading-ball', () => ({
  LoadingBall: (props: unknown) => ({ type: 'loading-ball', props }),
}));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ background: '#000', backgroundElement: '#111', backgroundSelected: '#222', border: '#333', primary: '#0f0', onPrimary: '#000' }),
}));
vi.mock('@/providers/experience-mode-provider', () => ({
  useExperienceMode: () => experience,
}));

import { ExperienceEntry } from './experience-entry';

type Button = ReactElement<{ label: string; tone?: string }>;

function buttons(node: unknown): Button[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ label?: string; children?: unknown }>;
  if (typeof element.props?.label === 'string') return [element as Button];
  return buttons(element.props?.children);
}

describe('ExperienceEntry action hierarchy', () => {
  beforeEach(() => {
    experience.checkingSession = false;
    experience.sessionUnavailable = false;
  });

  it('renders exactly one primary entrance', () => {
    const output = buttons(ExperienceEntry());
    expect(output.map((button) => [button.props.label, button.props.tone])).toEqual([
      ['Sign in to Calvin Ballers', undefined],
      ['Browse the demo app', 'secondary'],
    ]);
    expect(output.filter((button) => button.props.tone !== 'secondary')).toHaveLength(1);
  });

  it('offers only Try again when a stored session cannot reach the server', () => {
    experience.checkingSession = true;
    experience.sessionUnavailable = true;

    const output = buttons(ExperienceEntry());
    expect(output.map((button) => button.props.label)).toEqual(['Try again']);
  });

  it('never draws Sign in while a slow stored-session probe is still live', () => {
    experience.checkingSession = true;

    expect(buttons(ExperienceEntry()).map((element) => element.props.label)).toEqual([
      'Opening Calvin Ballers…',
    ]);
  });
});
