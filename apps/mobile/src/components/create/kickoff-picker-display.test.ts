import { describe, expect, it } from 'vitest';

import { kickoffDisplay } from './kickoff-picker-display';
import { carrierMatchesParts } from './kickoff-picker-props';

const AFTERNOON = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };
/** Valid in Detroit, missing under `Europe/Berlin` — the case the whole state machine is for. */
const SKIPPED = { year: 2026, month: 3, day: 29, hour: 2, minute: 30 };

const representable = () => true;
const unrepresentable = () => false;

describe('kickoffDisplay', () => {
  it('shows the value in the pickers when the device can represent it', () => {
    const { pickers } = kickoffDisplay(AFTERNOON, false, representable);

    expect(pickers?.role).toBe('current');
    expect(carrierMatchesParts(pickers!.carrier, AFTERNOON)).toBe(true);
  });

  it('renders no control for a time the device skips, until the host asks', () => {
    expect(kickoffDisplay(SKIPPED, false, unrepresentable).pickers).toBeNull();
  });

  it('seeds a replacement at noon once the host asks to choose again', () => {
    const { pickers } = kickoffDisplay(SKIPPED, true, unrepresentable);

    expect(pickers?.role).toBe('replacement');
    // Both sides constructed, so the runner's own zone cancels rather than participates.
    expect(pickers!.carrier).toEqual(new Date(2026, 2, 29, 12, 0, 0, 0));
  });

  /**
   * **Round six's blocker, as an assertion.** Tapping "choose again" set `reselecting` and the
   * component then dropped the exact label, leaving a noon carrier as the only time on screen
   * while the form still held `02:30` — and Create could submit `02:30`, because the parent
   * could not see the reselect. The screen said noon; the form said half past two.
   */
  it('never drops the exact value from the screen, in any state', () => {
    const states = [
      kickoffDisplay(AFTERNOON, false, representable),
      kickoffDisplay(AFTERNOON, true, representable),
      kickoffDisplay(SKIPPED, false, unrepresentable),
      kickoffDisplay(SKIPPED, true, unrepresentable),
    ];

    expect(states.map((state) => state.exact)).toEqual([AFTERNOON, AFTERNOON, SKIPPED, SKIPPED]);
  });

  /**
   * The first blocker, kept closed: a carrier is only ever labelled `current` when it genuinely
   * carries the parts. Anything else on screen is a starting point for a new choice, and says so.
   */
  it('only calls a carrier current when it actually carries the parts', () => {
    for (const reselecting of [false, true]) {
      for (const [value, can] of [[AFTERNOON, representable], [SKIPPED, unrepresentable]] as const) {
        const { pickers } = kickoffDisplay(value, reselecting, can);

        if (pickers?.role === 'current') {
          expect(carrierMatchesParts(pickers.carrier, value)).toBe(true);
        }
      }
    }
  });
});
