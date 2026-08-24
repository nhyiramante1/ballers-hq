import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-image` reads `__DEV__` at module load, which vitest does not define, so any suite that
 * transitively imports `PlayerBadge` fails at *collection* rather than in a test. Same trap
 * CV-101 hit with `expo-symbols` and CV-102 avoided with a type-only import; the badge now
 * renders a real asset, so the value import is unavoidable here and gets stubbed instead.
 */
vi.mock('expo-image', () => ({ Image: 'Image' }));
// CV-117: the manager mark is now an expo-symbols icon, same trap, same fix — see the mock's
// use across this codebase (action-button.test.tsx, roster-row.test.tsx, and others).
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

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
