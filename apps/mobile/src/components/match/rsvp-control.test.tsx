import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// `expo-symbols` reads React Native's `__DEV__` at module load, which vitest does not define.
// Stubbed with a marker so tests can also assert its presence — CV-101c uses this file.
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: () => null }));

import { RsvpControl, type HostHandoff } from './rsvp-control';
import { AlertDialog, type AlertDialogProps } from '@/components/ui/alert-dialog';

/**
 * The dialog is the **first child of a fragment whose second child is the controls**, not the
 * root element — merge-seat P2, 2026-10-17. Reaching for it through here rather than asserting on
 * the root is what lets `keeps the RSVP controls mounted behind the dialog` below be a real check:
 * an implementation that went back to returning the dialog alone would fail that test instead of
 * quietly passing this one.
 */
function sideDialogOf(result: ReturnType<typeof RsvpControl>): ReactElement<AlertDialogProps> {
  const children = (result as ReactElement<{ children: unknown[] }>).props.children;
  return children[0] as ReactElement<AlertDialogProps>;
}

describe('RSVP side dialog', () => {
  it('names both squads, explains finality, and only submits a deliberate choice', () => {
    const onChoose = vi.fn(), onCancel = vi.fn(), onChange = vi.fn();
    const dialog = sideDialogOf(RsvpControl({ value: null, disabled: false, onChange,
      sideChoice: { rsvp: 'out', sides: [{ id: 'home', name: 'Riverside' }, { id: 'away', name: 'City' }], onChoose, onCancel },
    }));
    expect(dialog.type).toBe(AlertDialog);
    expect(dialog.props.message).toContain('final for this match');
    expect(dialog.props.actions?.map(action => action.label)).toEqual(['Riverside', 'City', 'Cancel']);
    expect(onChoose).not.toHaveBeenCalled();
    dialog.props.actions![1]!.onPress();
    expect(onChoose).toHaveBeenCalledWith('away');
    expect(onChange).not.toHaveBeenCalled();
    dialog.props.actions![2]!.onPress();
    dialog.props.onDismiss!();
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
  it('refuses a side submission while disabled', () => {
    const onChoose = vi.fn();
    const dialog = sideDialogOf(RsvpControl({ value: null, disabled: true, onChange: vi.fn(),
      sideChoice: { rsvp: 'in', sides: [{ id: 'home', name: 'Riverside' }], onChoose, onCancel: vi.fn() },
    }));
    dialog.props.actions![0]!.onPress();
    expect(onChoose).not.toHaveBeenCalled();
  });
  /**
   * The P2 itself. Asking the side question used to `return` the dialog, which unmounted the three
   * RSVP buttons and remounted them on cancel — a flicker paid on every dismissal for no gain,
   * since `AlertDialog` is a `Modal` and already draws over what is beneath it.
   */
  it('keeps the RSVP controls mounted behind the dialog', () => {
    const result = RsvpControl({ value: 'in', disabled: false, onChange: vi.fn(),
      sideChoice: { rsvp: 'in', sides: [{ id: 'home', name: 'Riverside' }], onChoose: vi.fn(), onCancel: vi.fn() },
    }) as ReactElement<{ children: ReactElement<{ accessibilityLabel?: string }>[] }>;
    const controls = result.props.children[1];
    expect(controls?.props.accessibilityLabel).toBe('Current RSVP: in');
  });
});

type ButtonElement = ReactElement<{
  label: string;
  accessibilityLabel?: string;
  accessibilityState: { selected: boolean; disabled: boolean };
  tone?: 'primary' | 'secondary' | 'warning' | 'danger' | 'dangerSoft';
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

  it('keeps green and the selected marker on "I\'m out" when the viewer is out', () => {
    const options = buttons(RsvpControl({ value: 'out', disabled: false, onChange: vi.fn() }));

    const rejoin = options.find((b) => b.props.label === "I'm in");
    const out = options.find((b) => b.props.accessibilityState?.selected);

    expect(rejoin?.props.tone).toBe('secondary');
    expect(out?.props.label).toBe("✓ I'm out · Selected");
    expect(out?.props.tone).toBe('primary');
    expect(options.filter((b) => b.props.tone === 'primary')).toHaveLength(1);
  });

  it('keeps the green on the current selection in every state', () => {
    for (const value of ['in', 'conditional', 'out'] as const) {
      const options = buttons(RsvpControl({ value, disabled: false, onChange: vi.fn() }));
      const primaries = options.filter((b) => b.props.tone === 'primary');

      expect(primaries).toHaveLength(1);
      expect(primaries[0]?.props.accessibilityState?.selected).toBe(true);
    }
  });

  /**
   * **The stay-in control must be findable and must not look like a candidate — owner-reported
   * twice.** It sat last, below every successor tile, wearing the same `secondary` grey as them.
   * That is CV-101's defect on the branch CV-101 did not touch: the control preserving the status
   * quo was both buried and camouflaged.
   *
   * Asserted by position and by tone, in both arms, because fixing one arm and not the other is
   * exactly how this survived the first report.
   */
  it("puts staying in above the successor list and gives it the primary tone", () => {
    const withCandidates = buttons(RsvpControl({
      value: 'in', disabled: false, onChange: vi.fn(),
      host: { choosing: true, candidates: [
        { userId: 'u1', displayName: 'Danny Okafor' },
        { userId: 'u2', displayName: 'Theo Brandt' },
      ], onStart: vi.fn(), onCancel: vi.fn(), onHandOff: vi.fn() },
    }));

    const labels = withCandidates.map((b) => b.props.label);
    const stay = labels.indexOf("Never mind, I'm staying in");
    const firstCandidate = labels.indexOf('Danny Okafor');

    expect(stay).toBeGreaterThan(-1);
    expect(firstCandidate).toBeGreaterThan(-1);
    expect(stay).toBeLessThan(firstCandidate);

    const stayButton = withCandidates.find((b) => b.props.label === "Never mind, I'm staying in");
    // Not `secondary`: that is the grey every candidate wears, which is what made it invisible.
    expect(stayButton?.props.tone).toBeUndefined();
  });

  it("offers the same escape when there is nobody to hand over to", () => {
    const noCandidates = buttons(RsvpControl({
      value: 'in', disabled: false, onChange: vi.fn(),
      host: { choosing: true, candidates: [], onStart: vi.fn(), onCancel: vi.fn(), onHandOff: vi.fn() },
    }));

    expect(noCandidates.map((b) => b.props.label)).toContain("Never mind, I'm staying in");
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

  it('warns on host departure choices instead of encouraging them as primary', () => {
    const withCandidates = buttons(RsvpControl({
      value: 'in',
      disabled: false,
      onChange: vi.fn(),
      host: handoff({ choosing: true }),
    }));
    const withoutCandidates = buttons(RsvpControl({
      value: 'in',
      disabled: false,
      onChange: vi.fn(),
      host: handoff({ choosing: true, candidates: [] }),
    }));

    expect(withCandidates.find((button) => button.props.label === 'Drop out, pass to the most reliable')?.props.tone)
      .toBe('warning');
    expect(withoutCandidates.find((button) => button.props.label === 'Drop out anyway')?.props.tone)
      .toBe('warning');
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
