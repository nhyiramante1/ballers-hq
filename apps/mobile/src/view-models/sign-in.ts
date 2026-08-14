/**
 * What happens when someone taps "Continue with Google", separated from the screen that
 * holds the pending flag.
 *
 * Extracted for the reason CV-8 extracted `dropOutNotice`: the mobile test project runs
 * without a renderer, so anything inside a component with `useState` cannot be reached by
 * a test. The decisions here — which provider, what counts as a failure worth showing —
 * are the parts worth asserting, and the `useState` around them is not.
 */

/** The shape this needs from Better Auth's client. Structural, so the real client fits. */
export type SocialSignIn = (input: {
  provider: string;
  callbackURL: string;
}) => Promise<{ error?: { message?: string } | null }>;

export type SignInOutcome = { ok: true } | { ok: false; message: string | null };

/**
 * `null` message means "failed, say nothing" — which is the cancellation path.
 *
 * On native the OAuth browser opens over a still-mounted app, so the overwhelmingly common
 * way this ends unsuccessfully is the person dismissing it. That is a normal thing to do,
 * and an alarming red message for it would be its own small dishonesty on a screen whose
 * whole argument is that the app tells the truth. A real provider error still surfaces.
 */
export async function startGoogleSignIn(
  socialSignIn: SocialSignIn,
  callbackURL = '/',
): Promise<SignInOutcome> {
  try {
    const { error } = await socialSignIn({ provider: 'google', callbackURL });
    if (error) {
      return { ok: false, message: error.message ?? 'Sign-in could not be started. Try again.' };
    }
    return { ok: true };
  } catch {
    // A dismissed browser rejects rather than resolving with an `error` field.
    return { ok: false, message: null };
  }
}
