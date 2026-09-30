import { describe, expect, it } from 'vitest';

import { parsePitchStyle, pitchStyleSnapshot, setPitchStyle, subscribePitchStyle } from './pitch-style';

describe('one-side pitch style (owner, 2026-09-30)', () => {
  it('reads only the two known styles', () => {
    expect(parsePitchStyle('flat')).toBe('flat');
    expect(parsePitchStyle('angled')).toBe('angled');
    expect(parsePitchStyle('tilted')).toBeNull();
    expect(parsePitchStyle(null)).toBeNull();
  });

  it('defaults to angled and tells every subscriber when it changes', () => {
    expect(pitchStyleSnapshot()).toBe('angled');
    let calls = 0;
    const stop = subscribePitchStyle(() => { calls += 1; });
    setPitchStyle('flat');
    expect(pitchStyleSnapshot()).toBe('flat');
    setPitchStyle('flat');
    expect(calls).toBe(1);
    stop();
    setPitchStyle('angled');
    expect(calls).toBe(1);
  });
});
