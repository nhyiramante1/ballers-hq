import { describe, expect, it } from 'vitest';

import { ACCOUNT_ACTION_TONE } from './account-action-tone';

describe('account action hierarchy — CV-174', () => {
  it('keeps reversible sign-out weaker than irreversible account deletion', () => {
    expect(ACCOUNT_ACTION_TONE).toEqual({
      signOut: 'warning',
      deleteAccount: 'danger',
    });
    expect(ACCOUNT_ACTION_TONE.signOut).not.toBe(ACCOUNT_ACTION_TONE.deleteAccount);
  });
});
