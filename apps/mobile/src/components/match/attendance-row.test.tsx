import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { AttendanceRow as AttendanceRowModel } from '@campus-ball/shared/match-rules';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ warning: '#ff0', textSecondary: '#aaa' }) }));
vi.mock('@/components/themed-text', () => ({ ThemedText: ({ children }: { children?: ReactNode }) => children }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: () => null }));

import { AttendanceRow } from './attendance-row';

function findAction(node: ReactNode, label: string): ReactElement<{ onPress(): void; disabled: boolean; accessibilityRole?: string }> | null {
  if (Array.isArray(node)) return node.map(child => findAction(child, label)).find(Boolean) ?? null;
  if (node === null || typeof node !== 'object' || !('props' in node)) return null;
  const element = node as ReactElement<{ accessibilityLabel?: string; children?: ReactNode }>;
  if (element.props.accessibilityLabel === label) return element as ReactElement<{ onPress(): void; disabled: boolean }>;
  return findAction(element.props.children, label);
}

describe('compact attendance record', () => {
  it.each(['no_show', 'present', 'late'] as const)('uses arrival evidence, not just walk-in commitment, for %s', async attendance => {
    const match = await createMockApi().getMatchBySlug('match-on');
    const row: AttendanceRowModel<MatchPlayer> = { player: { ...match.players[0]!, attendance,
      commitment: 'walk_in', firstCommittedAt: match.kickoffAt, checkedInAt: null },
      label: attendance === 'no_show' ? 'Absent' : 'Played', tone: 'default', canVouch: false, canUndoVouch: false, vouchedBy: null };
    const html = renderToStaticMarkup(AttendanceRow({ row }));
    expect(html.includes('Joined on the day')).toBe(attendance !== 'no_show');
    if (attendance === 'no_show') expect(html).toContain('Absent');
  });
  it('keeps the profile link independent from the vouch and undo actions', async () => {
    const match = await createMockApi(createReviewFixtureState(FIXTURE_ANCHOR)).getMatchBySlug('review-squad-completed');
    const row: AttendanceRowModel<MatchPlayer> = { player: match.players[0]!, label: 'Played', tone: 'default',
      canVouch: true, canUndoVouch: true, vouchedBy: null };
    const open = vi.fn(), vouch = vi.fn(), undo = vi.fn();
    const tree = AttendanceRow({ row, dayRating: 82, onOpenProfile: open, onVouch: vouch, onUndoVouch: undo });
    const profile = findAction(tree, `Open ${row.player.displayName}'s profile, rated 82, Played`);
    expect(profile).not.toBeNull();
    expect(profile?.props.accessibilityRole).toBe('button');
    profile?.props.onPress();
    expect(open).toHaveBeenCalledOnce();
    expect(vouch).not.toHaveBeenCalled();
    expect(undo).not.toHaveBeenCalled();
    findAction(tree, `Vouch for ${row.player.displayName}`)?.props.onPress();
    expect(vouch).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
  });

  it('uses a vouched pill and a small undo action with the original callback', async () => {
    const match = await createMockApi(createReviewFixtureState(FIXTURE_ANCHOR)).getMatchBySlug('review-squad-completed');
    const row: AttendanceRowModel<MatchPlayer> = { player: match.players[0]!, label: 'Played', tone: 'default',
      canVouch: false, canUndoVouch: true, vouchedBy: { userId: 'host', displayName: 'Mante' } };
    const undo = vi.fn();
    const tree = AttendanceRow({ row, onUndoVouch: undo });
    const html = renderToStaticMarkup(tree);
    expect(html).toContain('Played · vouched');
    expect(html).toContain('Vouched by');
    expect(html).toContain('Mante');
    expect(html).toContain('Undo');
    findAction(tree, `Undo vouch for ${row.player.displayName}`)?.props.onPress();
    expect(undo).toHaveBeenCalledOnce();
    expect(findAction(AttendanceRow({ row, disabled: true, onUndoVouch: undo }),
      `Undo vouch for ${row.player.displayName}`)?.props.disabled).toBe(true);
  });

  it('keeps vouching available only when the caller supplies its capability', async () => {
    const match = await createMockApi().getMatchBySlug('match-on');
    const row: AttendanceRowModel<MatchPlayer> = { player: match.players[0]!, label: 'Not checked in', tone: 'warning',
      canVouch: true, canUndoVouch: false, vouchedBy: null };
    const vouch = vi.fn();
    findAction(AttendanceRow({ row, onVouch: vouch }), `Vouch for ${row.player.displayName}`)?.props.onPress();
    expect(vouch).toHaveBeenCalledOnce();
    expect(findAction(AttendanceRow({ row }), `Vouch for ${row.player.displayName}`)).toBeNull();
  });
});
