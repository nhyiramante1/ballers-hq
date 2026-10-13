import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundSelected: '#222', danger: '#a00', dangerSoft: '#b00', onDanger: '#fff',
    onDangerSoft: '#fff', onPrimary: '#000', onWarning: '#000', primary: '#0f0',
    text: '#fff', textSecondary: '#aaa', warning: '#fa0', border: '#333',
    backgroundElement: '#111',
  }),
}));

import { ActionButton } from '@/components/ui/action-button';
import { PlayerSafetyActions } from './player-safety-actions';

function flatten(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (!isValidElement(node)) return [];
  const children = (node.props as { children?: ReactNode }).children;
  return [node, ...flatten(children)];
}

function labels(node: ReactNode): string[] {
  return flatten(node)
    .filter((element) => element.type === ActionButton)
    .map((element) => String((element.props as { label?: unknown }).label));
}

const handlers = { isSelf: false, onReport: () => {}, onBlock: () => {}, onUnblock: () => {} };

/**
 * **CV-182.** This replaces `apps/web/src/app/player-report-gating.test.ts`, which read this
 * screen's source with `readFileSync` and asserted the Report control sat inside
 * `showsReportPlayer(blockState) && (…)`.
 *
 * **The old guard could only ask whether the source looked right.** These ask what the component
 * does, which is the question that mattered — and they cannot go red because somebody renamed a
 * variable, reordered a prop or reformatted a line, all of which turned that guard red at some
 * point.
 */
describe('PlayerSafetyActions gates Report on the resolved block state', () => {
  it('renders no Report, Block, or Unblock controls for the signed-in player', () => {
    expect(PlayerSafetyActions({ blockState: 'clear', busy: false, ...handlers, isSelf: true })).toBeNull();
    expect(PlayerSafetyActions({ blockState: 'blocked', busy: false, ...handlers, isSelf: true })).toBeNull();
  });

  it('keeps Report and Block reachable while viewer identity is unavailable', () => {
    // Only a known self hides them; the server refuses a self-target, and hiding safety controls
    // from everyone on a failed identity read would breach App Review 1.2.
    expect(PlayerSafetyActions({ blockState: 'clear', busy: false, ...handlers, isSelf: null })).not.toBeNull();
  });

  /**
   * **The behaviour the old guard protected**, stated directly: Report is reachable only once the
   * safety-state read has proved the viewer has not already blocked this player. CV-164's owner
   * report was Report sitting above Unblock.
   */
  it('offers Report only when the block state is clear', () => {
    expect(labels(PlayerSafetyActions({ blockState: 'clear', busy: false, ...handlers })))
      .toContain('Report player');
  });

  it('withholds Report from somebody already blocked', () => {
    const shown = labels(PlayerSafetyActions({ blockState: 'blocked', busy: false, ...handlers }));

    expect(shown).not.toContain('Report player');
    expect(shown).toContain('Unblock player');
  });

  /**
   * **An unreadable state must not offer an action that may be a no-op.** `blockUser` is
   * idempotent, so a Block button there looked like success while changing nothing — CV-156's
   * "safe default" lesson.
   */
  it('offers neither Report nor a block control when the state could not be read', () => {
    const shown = labels(PlayerSafetyActions({ blockState: 'unknown', busy: false, ...handlers }));

    expect(shown).toEqual([]);
  });

  /** One control naming the state you are in, never both — the confusion CV-156 existed to end. */
  it('never offers Block and Unblock at the same time', () => {
    for (const blockState of ['clear', 'blocked', 'unknown'] as const) {
      const shown = labels(PlayerSafetyActions({ blockState, busy: false, ...handlers }));
      expect(shown.filter((label) => label.startsWith('Block') || label.startsWith('Unblock')))
        .toHaveLength(blockState === 'unknown' ? 0 : 1);
    }
  });

  it('names the work in flight and disables the control while it runs', () => {
    const blocking = flatten(PlayerSafetyActions({ blockState: 'clear', busy: true, ...handlers }))
      .find((element) => element.type === ActionButton
        && String((element.props as { label?: unknown }).label).startsWith('Blocking'));

    expect(blocking).toBeDefined();
    expect((blocking?.props as { disabled?: boolean }).disabled).toBe(true);
  });

  it('surfaces a failure without removing the control that caused it', () => {
    const shown = PlayerSafetyActions({
      blockState: 'clear', busy: false, error: 'Could not block that player.', ...handlers,
    });

    expect(labels(shown)).toContain('Block player');
    expect(flatten(shown).some((element) => {
      const children = (element.props as { children?: unknown }).children;
      return children === 'Could not block that player.';
    })).toBe(true);
  });
});
