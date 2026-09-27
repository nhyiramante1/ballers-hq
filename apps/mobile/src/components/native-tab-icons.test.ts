import { describe, expect, it } from 'vitest';

import { TAB_ICONS } from './native-tab-icons';

describe('organiser tab icons', () => {
  it('gives Competitions and Account distinct native symbols on both phone platforms', () => {
    expect(TAB_ICONS.competitions.sf).not.toEqual(TAB_ICONS.account.sf);
    expect(TAB_ICONS.competitions.md).not.toEqual(TAB_ICONS.account.md);
    expect(TAB_ICONS.competitions.sf.selected).toContain('trophy');
    expect(TAB_ICONS.account.sf.selected).toContain('person');
  });
});
