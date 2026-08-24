import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/**
 * **CV-116: the marks live together, not in two columns.** The owner reported the manager icon and
 * "always there" sitting at different heights. The cause was structural — the role mark was inside
 * the name column and the reliability badge in the actions column, so a name wrapping to two lines
 * moved one and not the other. Asserted against the source because CV-56 means nothing here renders
 * a mobile screen, so a layout test cannot be written to replace it.
 */
describe('CV-116 — role marks and the reliability badge share one row', () => {
  const rows = ['apps/mobile/src/components/player/player-row.tsx',
                'apps/mobile/src/components/match/roster-row.tsx'];

  it('keeps no role mark inside a name row in either roster', () => {
    for (const file of rows) {
      const source = readFileSync(join(process.cwd(), file), 'utf8');
      const nameRowUse = source.indexOf('styles.nameRow');
      // Either nameRow is gone entirely, or it no longer wraps the mark.
      if (nameRowUse !== -1) {
        const after = source.slice(nameRowUse, nameRowUse + 400);
        expect(after).not.toContain('<SquadRoleMark');
      }
    }
  });

  it('puts the marks in one shared container in both rosters', () => {
    for (const file of rows) {
      const source = readFileSync(join(process.cwd(), file), 'utf8');
      const marks = source.indexOf('styles.marks');
      expect(marks, `${file} has no marks row`).toBeGreaterThan(-1);
      const block = source.slice(marks, marks + 500);
      expect(block).toContain('<SquadRoleMark');
      expect(block).toContain('<ReliabilityBadge');
    }
  });

  it('shows the founding badge on the squad roster, which had none before CV-116', () => {
    const source = readFileSync(join(process.cwd(), rows[0]), 'utf8');
    expect(source).toContain('showsFoundingBadge(player)');
    expect(source).toContain('kind="founder"');
  });
});
