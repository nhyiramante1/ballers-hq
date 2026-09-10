import type { MatchPlayer, MatchRole } from '@campus-ball/shared/contract';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/themed-text', () => ({ ThemedText: 'themed-text' }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: 'avatar' }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: 'action-button' }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ border: '#aaa', warning: '#fa0' }),
}));

import { RoleRow, roleClaimantAvatarUrl } from './role-row';

const role = {
  kind: 'ball',
  isRequired: true,
  claimedBy: { id: 'user-ada', displayName: 'Ada Keeper' },
} as MatchRole;

const player = (overrides: Partial<MatchPlayer>): MatchPlayer => ({
  id: 'match-player-row',
  userId: 'user-ada',
  displayName: 'Ada Keeper',
  avatarUrl: 'demo-avatar://ada-keeper',
  rsvp: 'in',
  rsvpAt: '2026-09-09T12:00:00.000Z',
  source: 'app',
  isVerified: true,
  checkedInAt: null,
  attendance: 'unknown',
  team: null,
  lineupSlot: null,
  badge: 'new',
  ...overrides,
} as MatchPlayer);

describe('claimed role avatars — CV-171', () => {
  it('joins the claimant account id to the roster user id, not its match-local row id', () => {
    expect(roleClaimantAvatarUrl(role, [player({})])).toBe('demo-avatar://ada-keeper');
    expect(roleClaimantAvatarUrl(role, [player({ userId: 'somebody-else', id: 'user-ada' })]))
      .toBeNull();
  });

  it('passes the resolved art to Avatar and keeps null as the initials fallback', () => {
    const render = (avatarUrl: string | null) => RoleRow({
      role,
      avatarUrl,
      viewerId: null,
      disabled: false,
      open: true,
      onClaim: vi.fn(),
      onRelease: vi.fn(),
    }) as ReactElement<{ children: ReactElement<{ avatarUrl: string | null }>[] }>;

    expect(render('demo-avatar://ada-keeper').props.children[0].props.avatarUrl)
      .toBe('demo-avatar://ada-keeper');
    expect(render(null).props.children[0].props.avatarUrl).toBeNull();
  });
});
