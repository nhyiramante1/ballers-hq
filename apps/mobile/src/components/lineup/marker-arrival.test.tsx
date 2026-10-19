import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('expo-image', () => ({ Image: 'Image' }));

import { LineupMarkerContent } from './marker-content';

const colour = { shirt: '#1b8f4d', trim: '#ffffff', number: '#ffffff' } as never;

function render(overrides: Record<string, unknown>, showArrival: boolean) {
  return LineupMarkerContent({
    player: {
      id: 'p1', userId: 'u1', displayName: 'Ama Boateng', avatarUrl: null,
      rsvp: 'in', rsvpAt: '', source: 'app', isVerified: true,
      checkedInAt: null, attendance: 'unknown', onMyWayAt: null, onMyWayEtaMin: null,
      team: 'a', lineupSlot: null, badge: 'new', rating: 70, jerseyNo: 9,
      preferredPositions: ['mid'], ...overrides,
    } as never,
    colour, isViewer: false, showArrival,
  }) as ReactElement<{ style: unknown[]; children: unknown }>;
}

/**
 * Walks the whole marker, because **the fade is on the drawn player and deliberately not on the
 * root**. Putting it on the root faded the clock badge too — the one signal that compensates for
 * the fade — since opacity multiplies down a subtree and a child cannot undo it.
 */
function faded(node: unknown): number {
  if (Array.isArray(node)) return node.reduce<number>((n, child) => n + faded(child), 0);
  if (node === null || typeof node !== 'object') return 0;
  const element = node as ReactElement<{ style?: unknown; children?: unknown }>;
  const own = JSON.stringify(element.props?.style ?? null).includes('"opacity":0.45') ? 1 : 0;
  return own + faded(element.props?.children);
}

function isFaded(node: ReactElement<{ style: unknown[] }>): boolean {
  return faded(node) > 0;
}

/** The clock must never be inside anything faded, or it is a grey smudge on a dim shirt. */
function clockIsCrisp(node: unknown): boolean {
  if (Array.isArray(node)) return node.every(clockIsCrisp);
  if (node === null || typeof node !== 'object') return true;
  const element = node as ReactElement<{ style?: unknown; children?: unknown }>;
  const isClock = typeof element.props?.children === 'string' && element.props.children.includes('🕐');
  if (isClock) return !JSON.stringify(element.props?.style ?? null).includes('"opacity":0.45');
  return clockIsCrisp(element.props?.children);
}

describe('the pitch shows who is here', () => {
  it('fades a player who has not arrived, once the caller asks', () => {
    expect(isFaded(render({}, true))).toBe(true);
  });

  it('leaves a checked-in player at full strength', () => {
    expect(isFaded(render({ checkedInAt: '2026-08-14T20:05:00.000Z', attendance: 'present' }, true))).toBe(false);
  });

  it('leaves a vouched player at full strength even with no timestamp', () => {
    expect(isFaded(render({ attendance: 'present' }, true))).toBe(false);
  });

  /**
   * The default matters more than it looks. Before kickoff nobody has arrived, so a pitch that
   * faded by default would be entirely grey on every lineup and read as a rendering fault — and
   * the editor, where none of this is meaningful, would inherit it too.
   */
  it('draws the clock at full strength, never through the fade', () => {
    expect(clockIsCrisp(render({}, true))).toBe(true);
  });

  it('changes nothing at all unless asked', () => {
    expect(isFaded(render({}, false))).toBe(false);
  });
});
