import { describe, expect, it } from 'vitest';

import { tabScreenState } from './tab-screen-state';

describe('tabScreenState', () => {
  it('keeps initial loading exclusive before stale flags have been cleared', () => {
    expect(tabScreenState({ loading: true, signedOut: true, hasError: true })).toBe('loading');
  });

  it('sends a settled signed-out session to sign-in instead of retry', () => {
    expect(tabScreenState({ loading: false, signedOut: true, hasError: true })).toBe('signed-out');
  });

  it('preserves retry for an ordinary settled failure', () => {
    expect(tabScreenState({ loading: false, signedOut: false, hasError: true })).toBe('error');
  });

  it('leaves empty, populated, and background-refresh screens settled', () => {
    expect(tabScreenState({ loading: false, signedOut: false, hasError: false })).toBe('ready');
  });
});
