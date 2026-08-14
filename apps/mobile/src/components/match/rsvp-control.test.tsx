import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RsvpControl, type HostHandoff } from './rsvp-control';

type ButtonElement = ReactElement<{
  label: string;
  accessibilityLabel?: string;
  accessibilityState: { selected: boolean; disabled: boolean };
  onPress: () => void;
}>;

/** Every button in the returned tree, however deeply the branches nest it. */
function buttons(node: unknown): ButtonElement[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (node === null || typeof node !== 'object') return [];
  const element = node as ReactElement<{ label?: string; children?: unknown }>;
  if (typeof element.props?.label === 'string') return [element as ButtonElement];
  return buttons(element.props?.children);
}

function press(node: unknown, label: string): void {
  const target = buttons(node).find((button) => button.props.label === label);
  if (!target) throw new Error(`No button labelled "${label}" in ${buttons(node).map((b) => b.props.label).join(' | ')}`);
  target.props.onPress();
}

function handoff(overrides: Partial<HostHandoff> = {}): HostHandoff {
  return {
    choosing: false,
    candidates: [{ userId: 'user-ama', displayName: 'Ama' }],
    onStart: vi.fn(),
    onCancel: vi.fn(),
    onHandOff: vi.fn(),
    ...overrides,
  };
}

describe('RsvpControl', () => {
  it('marks the current commitment in visible copy and accessibility state', () => {
    const output = RsvpControl({ value: 'conditional', disabled: false, onChange: vi.fn() });
    const options = buttons(output);
    const selected = options.find((button) => button.props.accessibilityState?.selected);

    expect(selected?.props.label).toBe('✓ In if it locks · Selected');
    expect(options.filter((button) => button.props.accessibilityState?.selected)).toHaveLength(1);
  });

  it("drops a non-host out in one interaction, with no extra step", () => {
    const onChange = vi.fn();
    const output = RsvpControl({ value: 'in', disabled: false, onChange });

    press(output, "I'm out");

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ rsvp: 'out' });
  });

  it("opens the successor step for a host instead of dropping immediately", () => {
    const onChange = vi.fn();
    const host = handoff();
    const output = RsvpControl({ value: 'in', disabled: false, onChange, host });

    press(output, "I'm out");

    expect(host.onStart).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('auto-passes with a null nominee, and never writes the RSVP separately', () => {
    const onChange = vi.fn();
    const host = handoff({ choosing: true });
    const output = RsvpControl({ value: 'in', disabled: false, onChange, host });

    press(output, 'Drop out, pass to the most reliable');

    expect(host.onHandOff).toHaveBeenCalledTimes(1);
    expect(host.onHandOff).toHaveBeenCalledWith(null);
    // The transfer endpoint writes the `out` RSVP itself, in the same transaction. A
    // second call from the screen would double-write the drop, and sequencing the two
    // would reintroduce the window where a host has left a match they still own.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('hands off to a named successor by userId, not by roster-row id', () => {
    const host = handoff({
      choosing: true,
      candidates: [{ userId: 'user-ama', displayName: 'Ama' }, { userId: 'user-kojo', displayName: 'Kojo' }],
    });
    const output = RsvpControl({ value: 'in', disabled: false, onChange: vi.fn(), host });

    press(output, 'Kojo');

    expect(host.onHandOff).toHaveBeenCalledWith('user-kojo');
  });

  it('still lets a host with nobody to hand to drop out, and says why', () => {
    const host = handoff({ choosing: true, candidates: [] });
    const output = RsvpControl({ value: 'in', disabled: false, onChange: vi.fn(), host });
    const labels = buttons(output).map((button) => button.props.label);

    // Not an empty nominee list and not an unexplained disabled button: the drop stays
    // available, because the server leaves `hostId` alone rather than inventing a
    // host-less match.
    expect(labels).toContain('Drop out anyway');
    expect(labels).not.toContain('Drop out, pass to the most reliable');

    press(output, 'Drop out anyway');
    expect(host.onHandOff).toHaveBeenCalledWith(null);
  });

  it('lets the host back out of the successor step without dropping', () => {
    const onChange = vi.fn();
    const host = handoff({ choosing: true });
    const output = RsvpControl({ value: 'in', disabled: false, onChange, host });

    press(output, "Never mind, I'm staying in");

    expect(host.onCancel).toHaveBeenCalledTimes(1);
    expect(host.onHandOff).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
