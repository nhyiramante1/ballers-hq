/**
 * Sign out is reversible and amber; deletion remains the stronger irreversible action.
 * Keeping the pair together makes their visual hierarchy one decision rather than two literals.
 */
export const ACCOUNT_ACTION_TONE = {
  signOut: 'warning',
  deleteAccount: 'danger',
} as const;
