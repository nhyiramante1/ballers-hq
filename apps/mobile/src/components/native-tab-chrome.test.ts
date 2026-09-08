import { describe, expect, it } from 'vitest';

import { nativeTabChrome } from './native-tab-chrome';

describe('nativeTabChrome', () => {
  it('selects a light translucent material for an explicitly light app', () => {
    expect(nativeTabChrome('light', 'ios', '#ffffff')).toEqual({
      backgroundColor: undefined,
      blurEffect: 'systemMaterialLight',
    });
  });

  it('selects a dark translucent material for a dark app', () => {
    expect(nativeTabChrome('dark', 'ios', '#101611')).toEqual({
      backgroundColor: undefined,
      blurEffect: 'systemMaterialDark',
    });
  });

  it('uses the resolved surface on Android, where tab blur is unavailable', () => {
    expect(nativeTabChrome('light', 'android', '#ffffff').backgroundColor).toBe('#ffffff');
  });
});
