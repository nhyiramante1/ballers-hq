export type TabScreenState = 'loading' | 'signed-out' | 'error' | 'ready';

/**
 * Resolves the mutually exclusive foreground state shared by Home, Profile, and Squad.
 * `loading` is initial load only; focus refreshes keep an already-settled screen visible.
 */
export function tabScreenState({
  loading,
  signedOut,
  hasError,
}: {
  loading: boolean;
  signedOut: boolean;
  hasError: boolean;
}): TabScreenState {
  if (loading) return 'loading';
  if (signedOut) return 'signed-out';
  if (hasError) return 'error';
  return 'ready';
}
