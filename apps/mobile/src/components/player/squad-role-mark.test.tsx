import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { PlayerBadge } from './player-badge';
import { SquadRoleMark, squadRoleLabel } from './squad-role-mark';

describe('SquadRoleMark', () => {
  it('uses the shared player-badge primitive for a manager', () => {
    const mark = SquadRoleMark({ role: 'manager' }) as ReactElement<{ kind: string; size: string }>;
    expect(mark.type).toBe(PlayerBadge);
    expect(mark.props).toMatchObject({ kind: 'manager', size: 'md' });
    expect(squadRoleLabel('manager')).toBe('squad manager');
  });

  it('shows ownership separately rather than relabelling it as management', () => {
    const mark = SquadRoleMark({ role: 'owner' }) as ReactElement<{ accessibilityLabel: string; children: string }>;
    expect(mark.props.accessibilityLabel).toBe('Squad owner');
    expect(mark.props.children).toBe('OWNER');
    expect(squadRoleLabel('owner')).toBe('squad owner');
  });

  it('does not decorate ordinary members', () => {
    expect(SquadRoleMark({ role: 'member' })).toBeNull();
    expect(squadRoleLabel('member')).toBeNull();
  });
});
