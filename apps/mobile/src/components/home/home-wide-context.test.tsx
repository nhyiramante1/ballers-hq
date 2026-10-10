import type { ReactElement, ReactNode } from 'react';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('expo-router', () => ({ router: { push } }));
vi.mock('@/components/match/home-check-in-call', () => ({ HomeCheckInCall: () => null }));
vi.mock('@/components/ui/match-card', () => ({ kickoffLabel: () => 'Saturday at 2:00 PM' }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ backgroundElement: '#fff', border: '#ddd' }),
}));

import { HomeWideContext } from './home-wide-context';

function findByLabel(node: ReactNode, label: string): ReactElement<{ onPress(): void }> | null {
  if (node === null || node === undefined || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
    return null;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByLabel(child, label);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object' && 'props' in node) {
    const element = node as ReactElement<{ accessibilityLabel?: string; children?: ReactNode; onPress?: () => void }>;
    if (element.props.accessibilityLabel === label && element.props.onPress) {
      return element as ReactElement<{ onPress(): void }>;
    }
    return findByLabel(element.props.children, label);
  }
  return null;
}

describe('Home wide squad link', () => {
  it('routes to the squad named by the card, not only the generic Squad tab', async () => {
    const api = createMockApi();
    const [summary] = await api.listMatches();
    if (!summary) throw new Error('the demo needs a match');
    const match = await api.getMatch(summary.id);
    const squad = match.viewer.viewerSquadId === match.awaySquad?.id ? match.awaySquad : match.squad;
    if (!squad) throw new Error('the viewed side needs a squad');

    const tree = HomeWideContext({ match, following: null, viewerId: null });
    const link = findByLabel(tree, `Open ${squad.name} squad`);
    expect(link).not.toBeNull();

    link?.props.onPress();

    expect(push).toHaveBeenCalledWith({ pathname: '/squad', params: { squadId: squad.id } });
  });
});
