import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.resetModules();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('one-side pitch style (owner, 2026-09-30)', () => {
  it('reads only the two known styles', async () => {
    const { parsePitchStyle } = await import('./pitch-style');
    expect(parsePitchStyle('flat')).toBe('flat');
    expect(parsePitchStyle('angled')).toBe('angled');
    expect(parsePitchStyle('tilted')).toBeNull();
    expect(parsePitchStyle(null)).toBeNull();
  });

  it('defaults to angled and tells every subscriber when it changes', async () => {
    const { pitchStyleSnapshot, setPitchStyle, subscribePitchStyle } = await import('./pitch-style');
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

  it('restores the saved choice after a new launch', async () => {
    const first = await import('./pitch-style');
    first.setPitchStyle('flat');
    expect(stored.get(first.PITCH_STYLE_KEY)).toBe('flat');

    vi.resetModules();
    const relaunched = await import('./pitch-style');
    const stop = relaunched.subscribePitchStyle(() => {});
    await vi.waitFor(() => expect(relaunched.pitchStyleSnapshot()).toBe('flat'));
    stop();
  });

  it('does not let a late stored value reverse a choice made during launch', async () => {
    const pitchStyle = await import('./pitch-style');
    stored.set(pitchStyle.PITCH_STYLE_KEY, 'flat');
    const stop = pitchStyle.subscribePitchStyle(() => {});

    pitchStyle.setPitchStyle('angled');
    await Promise.resolve();

    expect(pitchStyle.pitchStyleSnapshot()).toBe('angled');
    expect(stored.get(pitchStyle.PITCH_STYLE_KEY)).toBe('angled');
    stop();
  });
});
