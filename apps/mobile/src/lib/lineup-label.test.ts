import { describe, expect, it } from 'vitest';

import { lineupEditorLabel } from './lineup-label';

const base = {
  revision: 0,
  generatedAt: null,
  updatedAt: null,
  generated: false,
  isStale: false,
  teamColours: { a: 'green', b: 'white' } as const,
};

describe('lineupEditorLabel', () => {
  it('uses lineup provenance rather than the host team-mode preference', () => {
    expect(lineupEditorLabel(base)).toBe('MANUAL LINEUP');
    expect(lineupEditorLabel({ ...base, generatedAt: '2026-08-23T18:00:00.000Z', generated: true }))
      .toBe('EDIT AUTO LINEUP');
    expect(lineupEditorLabel({ ...base, generatedAt: '2026-08-23T18:00:00.000Z', generated: false }))
      .toBe('EDIT MANUAL LINEUP');
  });
});
