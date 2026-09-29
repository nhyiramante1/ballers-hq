import { describe, expect, it } from 'vitest';

import { JERSEY_NAME_FLOOR, JERSEY_NAME_FULL, jerseyFace, jerseyNameFontUnits } from './jersey';

const base = { displayName: 'Marcus Hale', nickname: null, jerseyNo: null } as const;
const own = { isOwn: true } as const;
const theirs = { isOwn: false } as const;

describe('jerseyFace', () => {
  it('shows the nickname big with the real name as a signature when both a nickname and number exist', () => {
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: 'Haley', jerseyNo: 9 }, own);
    expect(face).toEqual({ name: 'Haley', number: 9, signature: 'Marcus Hale', prompt: null });
  });

  it('falls back to the account name with no signature when there is no nickname', () => {
    // The signature exists only to disambiguate the nickname from the account name. A script
    // line repeating the caps above it would read as a bug, so it must be absent, not equal.
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: null, jerseyNo: 9 }, own);
    expect(face.name).toBe('Marcus Hale');
    expect(face.signature).toBeNull();
    expect(face.prompt).toBe('Add a nickname for the back of your shirt');
  });

  it('leaves the number null and prompts for it when a nickname is set but no number is', () => {
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: 'Haley', jerseyNo: null }, own);
    expect(face.number).toBeNull();
    expect(face.prompt).toBe('Set a number to show it here');
    // The signature still renders — the nickname is present, so the account name still needs a home.
    expect(face.signature).toBe('Marcus Hale');
  });

  it('collapses to a single prompt when both the nickname and number are missing', () => {
    // The common case for a fresh account. Two prompts stacked on one shirt is the failure this
    // rule exists to prevent, so this asserts exactly one line and that it names both.
    const face = jerseyFace(base, own);
    expect(face.name).toBe('Marcus Hale');
    expect(face.number).toBeNull();
    expect(face.signature).toBeNull();
    expect(face.prompt).toBe('Add a nickname and number to finish your shirt');
  });

  it('treats a whitespace-only nickname as no nickname', () => {
    // A nickname of spaces would otherwise render an empty caps line and suppress the prompt —
    // the trimmed-empty case has to behave exactly like null, not like a set value.
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: '   ', jerseyNo: 9 }, own);
    expect(face.name).toBe('Marcus Hale');
    expect(face.signature).toBeNull();
    expect(face.prompt).toBe('Add a nickname for the back of your shirt');
  });

  it('trims a real nickname rather than rendering its surrounding whitespace', () => {
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: '  Haley  ', jerseyNo: 9 }, own);
    expect(face.name).toBe('Haley');
  });

  it('keeps a jersey number of zero, which is a set number and not an absent one', () => {
    // `jerseyNo` is nullable; 0 is a legitimate value a truthiness check would drop into the
    // empty state. The distinction is null vs not-null, never falsy vs truthy.
    const face = jerseyFace({ displayName: 'Marcus Hale', nickname: 'Haley', jerseyNo: 0 }, own);
    expect(face.number).toBe(0);
    expect(face.prompt).toBeNull();
  });

  describe("somebody else's shirt", () => {
    // Owner 2026-09-25: "Set a number to show it here" appeared on a squadmate's shirt. Every
    // prompt speaks to the owner, so a shirt you are only looking at shows as it is.
    it.each([
      ['no nickname and no number', { displayName: 'Emmanuel Essel', nickname: null, jerseyNo: null }],
      ['a nickname but no number', { displayName: 'Emmanuel Essel', nickname: 'Pkay', jerseyNo: null }],
      ['a number but no nickname', { displayName: 'Emmanuel Essel', nickname: null, jerseyNo: 7 }],
    ] as const)('never prompts on a shirt with %s', (_, player) => {
      expect(jerseyFace(player, theirs).prompt).toBeNull();
    });

    it('still shows everything the shirt does carry', () => {
      expect(jerseyFace({ displayName: 'Emmanuel Essel', nickname: 'Pkay', jerseyNo: null }, theirs)).toEqual({
        name: 'Pkay', number: null, signature: 'Emmanuel Essel', prompt: null,
      });
    });
  });
});

describe('jerseyNameFontUnits', () => {
  it('prints a short name at full size, whatever iOS would have done', () => {
    expect(jerseyNameFontUnits('RAQUEL')).toBe(JERSEY_NAME_FULL);
    expect(jerseyNameFontUnits('Ama')).toBe(JERSEY_NAME_FULL);
  });

  it('shrinks a longer name toward the floor, never below it', () => {
    expect(jerseyNameFontUnits('ABCDEFGHI')).toBe(JERSEY_NAME_FULL);
    expect(jerseyNameFontUnits('ABCDEFGHIJ')).toBeCloseTo(46 / (10 * 0.72));
    const eleven = jerseyNameFontUnits('MARCUS HALE');
    expect(eleven).toBeLessThan(JERSEY_NAME_FULL);
    expect(eleven).toBeGreaterThanOrEqual(JERSEY_NAME_FLOOR);
    expect(jerseyNameFontUnits('A VERY LONG NICKNAME')).toBe(JERSEY_NAME_FLOOR);
  });
});
