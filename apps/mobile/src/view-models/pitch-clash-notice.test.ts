import type { PitchClash } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { pitchClashNotice } from './pitch-clash-notice';

const own = (title: string | null = 'Riverside FC v Beta House'): PitchClash => ({ relation: 'own', title });
const other = (title: string | null = null): PitchClash => ({ relation: 'other', title });

describe('the pitch clash nudge', () => {
  it('says nothing when the pitch is free', () => {
    expect(pitchClashNotice([], '6:00 PM')).toBeNull();
  });

  it('keeps the coordinator\'s own simultaneous fixtures plain, at any number', () => {
    expect(pitchClashNotice([own()], '6:00 PM')).toEqual({
      tone: 'plain',
      headline: 'You have another fixture here at 6:00 PM.',
      detail: null,
    });
    expect(pitchClashNotice([own(), own(), own()], '6:00 PM')).toEqual({
      tone: 'plain',
      headline: 'You have 3 other fixtures here at 6:00 PM.',
      detail: null,
    });
  });

  it('nudges for a stranger\'s match and names it only when the server did', () => {
    expect(pitchClashNotice([other()], '6:00 PM')).toEqual({
      tone: 'nudge',
      headline: 'Another match is booked here at 6:00 PM.',
      detail: null,
    });
    expect(pitchClashNotice([other('Eastside Rovers v Beta House')], '7:30 PM')).toEqual({
      tone: 'nudge',
      headline: 'Eastside Rovers v Beta House is booked here at 7:30 PM.',
      detail: null,
    });
  });

  /**
   * The point of the rule: the coordinator who is *meant* to be running three at once still hears
   * about the squad they have never met, and their own bookings drop to a second line rather than
   * burying it.
   */
  it('lets an outside match outrank your own and keeps yours as the detail', () => {
    expect(pitchClashNotice([own(), other(), own()], '6:00 PM')).toEqual({
      tone: 'nudge',
      headline: 'Another match is booked here at 6:00 PM.',
      detail: 'You have 2 other fixtures here then too.',
    });
  });

  it('counts several outside matches rather than naming one of them', () => {
    expect(pitchClashNotice([other('Knollcrest United v Alpha'), other()], '6:00 PM')).toEqual({
      tone: 'nudge',
      headline: '2 other matches are booked here at 6:00 PM.',
      detail: null,
    });
  });
});
