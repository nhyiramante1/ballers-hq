import { ApiClientError } from '@campus-ball/shared/mock';

/**
 * What happens when someone taps "Continue with Google", separated from the screen that
 * holds the pending flag.
 *
 * Extracted for the reason CV-8 extracted `dropOutNotice`: the mobile test project runs
 * without a renderer, so anything inside a component with `useState` cannot be reached by
 * a test. The decisions here — which provider, what counts as a failure worth showing —
 * are the parts worth asserting, and the `useState` around them is not.
 */

/**
 * Whether a failed request failed because nobody is signed in.
 *
 * Lives here rather than being re-checked at each call site because it is now asked by
 * more than one screen, and CB-21 pointed out it needs asking by more still — CV-13
 * answered it for the profile tab and left home and squad showing a retry control that
 * cannot succeed. Two inline copies would have become four.
 *
 * Deliberately narrow. Every *other* failure keeps its retry, because a network blip or a
 * server error genuinely can succeed on a second attempt; only this one cannot, and only
 * this one has a different answer to offer.
 *
 * `unknown` rather than `ApiClientError` so callers can hand it whatever `catch` gave
 * them without narrowing first, which is where a check like this usually gets skipped.
 */
export function isSignedOut(cause: unknown): boolean {
  return cause instanceof ApiClientError && cause.code === 'unauthorized';
}

export type SignInLanding = { action: 'back' } | { action: 'replace'; href: '/' };

/**
 * Where a successful sign-in puts you.
 *
 * A pure decision rather than two lines inside the screen, because CV-15 exists precisely
 * because the success path was never thought about — it deserves somewhere it can be
 * stated and checked rather than being an implicit consequence of navigation calls.
 *
 * Going back is right whenever something sent you here: the profile tab bounced you, and
 * returning to it is what you were trying to do. It is wrong on a cold start, where there
 * is nothing behind this screen and `back()` either does nothing or leaves the app on a
 * dead end — which is the same shape as the bug this replaces.
 */
export function signInLanding(canGoBack: boolean): SignInLanding {
  return canGoBack ? { action: 'back' } : { action: 'replace', href: '/' };
}

const WEB_APP_ROOT = '/app';
const RETURN_ORIGIN = 'https://ballers-return.invalid';

function sameOriginAppPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return null;
  }
  if (/\p{Cc}/u.test(value)) return null;

  try {
    const parsed = new URL(value, RETURN_ORIGIN);
    if (parsed.origin !== RETURN_ORIGIN) return null;
    if (parsed.pathname !== WEB_APP_ROOT && !parsed.pathname.startsWith(`${WEB_APP_ROOT}/`)) {
      return null;
    }
    // Returning to the sign-in screen would complete OAuth and immediately ask the person
    // to sign in again. It is same-origin, but it is never a useful destination.
    if (parsed.pathname === `${WEB_APP_ROOT}/sign-in`) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * The destination Better Auth may receive from the browser.
 *
 * Query parameters are user-controlled. Accepting only a relative, normalised `/app` path
 * makes an external callback impossible even when somebody edits `returnTo` by hand.
 */
export function webSignInCallbackURL(
  returnTo: string | null | undefined,
  configuredRoot: string | null | undefined,
): string {
  // This is a deployment root, not another return destination. A subpath, query or hash
  // here would corrupt the shared-link path assembled below, so only exact `/app` counts.
  const safeConfiguredRoot = sameOriginAppPath(configuredRoot);
  const fallback = safeConfiguredRoot === WEB_APP_ROOT ? safeConfiguredRoot : WEB_APP_ROOT;
  return sameOriginAppPath(returnTo) ?? fallback;
}

/** Preserve a shared match or squad destination through web OAuth, without changing native. */
export function sharedLinkSignInHref(
  destination: `/m/${string}` | `/s/${string}`,
  platform: string,
  configuredRoot: string | null | undefined,
): string {
  if (platform !== 'web') return '/sign-in';
  const root = webSignInCallbackURL(undefined, configuredRoot);
  const returnTo = webSignInCallbackURL(`${root}${destination}`, root);
  return `/sign-in?returnTo=${encodeURIComponent(returnTo)}`;
}

/** The shape this needs from Better Auth's client. Structural, so the real client fits. */
export type SocialSignIn = (input: {
  provider: string;
  callbackURL: string;
}) => Promise<{ error?: { message?: string } | null }>;

/**
 * Asking the client whether a session actually exists. Structural so the real
 * `authClient.getSession` fits, and loose about the payload because only its presence
 * matters here.
 */
export type GetSession = () => Promise<{ data?: unknown } | null | undefined>;

export type SignInOutcome =
  | { ok: true }
  | { ok: false; message: string | null; leaving?: false }
  /** The web provider is taking the whole page to its sign-in; nothing to show or confirm here. */
  | { ok: false; message: null; leaving: true };

/**
 * The providers this app offers.
 *
 * Apple is not a product choice: the App Store rejects any app that offers third-party
 * sign-in without also offering Sign in with Apple, so this list is a review requirement.
 *
 * Generalised from `startGoogleSignIn` rather than gaining a near-copy beside it — the two
 * would have differed only in a string literal, and this project has spent four separate
 * tasks consolidating exactly that shape.
 */
export type SocialProvider = 'google' | 'apple';

/** What each button says. Both forms are permitted by Apple's guidelines. */
export const PROVIDER_LABEL: Record<SocialProvider, string> = {
  apple: 'Continue with Apple',
  google: 'Continue with Google',
};

/**
 * **Only the button you pressed looks pressed — owner 2026-09-26.** *"When I click sign in with
 * Apple the sign in with Google button is like selected/pressed instead."*
 *
 * Neither button may start a second sign-in while one is in flight, because two concurrent OAuth
 * flows overwrite each other's `state`. That rule stands. What was wrong is how it looked:
 * `ActionButton` draws `disabled` with the same dim as a press, and Apple's button is drawn by Apple
 * and shows nothing. So pressing Apple dimmed only Google, which read as Google having been pressed.
 *
 * So a button dims only while its own sign-in is in flight. The other one keeps its look while
 * remaining disabled for touch and assistive technology, and `socialSignInStatus` says why.
 * `inFlight` in `app/sign-in.tsx` still closes the pre-render window in which two taps can land.
 */
export function socialButtonDimmed(provider: SocialProvider, pending: SocialProvider | null): boolean {
  return pending === provider;
}

/**
 * The line under the buttons while a sign-in is in flight. Apple's button cannot say "Opening…"
 * the way ours does, so without this nothing on screen would say the tap registered. Google already
 * says it on its own label.
 */
export function socialSignInStatus(pending: SocialProvider | null): string | null {
  return pending === 'apple' ? 'Continuing with Apple…' : null;
}

/**
 * `null` message means "failed, say nothing" — which is the cancellation path.
 *
 * On native the OAuth browser opens over a still-mounted app, so the overwhelmingly common
 * way this ends unsuccessfully is the person dismissing it. That is a normal thing to do,
 * and an alarming red message for it would be its own small dishonesty on a screen whose
 * whole argument is that the app tells the truth. A real provider error still surfaces.
 */
export async function startSocialSignIn(
  provider: SocialProvider,
  socialSignIn: SocialSignIn,
  getSession: GetSession,
  callbackURL = '/',
  leavesPage = false,
): Promise<SignInOutcome> {
  let response: Awaited<ReturnType<SocialSignIn>>;
  try {
    response = await socialSignIn({ provider, callbackURL });
  } catch {
    // A dismissed browser can reject rather than resolving with an `error` field.
    return { ok: false, message: null };
  }
  if (response.error) {
    return { ok: false, message: response.error.message ?? 'Sign-in could not be started. Try again.' };
  }
  // **On the web the provider takes the whole page away (owner, 2026-10-10).** Better Auth resolves
  // as it sends the browser to Google; asking for a session at that instant found none and flashed
  // "Sign-in did not complete" in the moment before the page left. The session is confirmed when the
  // provider sends the browser back, so there is nothing to check here.
  if (leavesPage) return { ok: false, message: null, leaving: true };

  try {
    // **The absence of an error is not a session.** This returned `{ ok: true }` here, and
    // the screen navigated on it — so on a real device the app left the sign-in screen
    // having authenticated nobody. The Expo plugin resolves without an error after the
    // browser is dismissed, and the plugin only writes the cookie when a response carries
    // one, so "no error" covers at least two states in which you are still signed out.
    // The only acceptance condition that means what the screen implies is a session that
    // exists when asked for.
    const session = await getSession();
    if (!session?.data) {
      // Cancellation and a failed cookie write are indistinguishable from here, and the
      // message has to serve both. Deliberately mild rather than silent: silence is what
      // let the live defect sit unnoticed, and "didn't complete" is true of a dismissal
      // without accusing anyone of anything.
      return { ok: false, message: 'Sign-in did not complete. Try again.' };
    }
    return { ok: true };
  } catch {
    // The browser completed, so a failure here is not cancellation. Hiding it would put
    // the user back on the same screen with no explanation and no evidence of a session.
    return { ok: false, message: 'Could not confirm sign-in. Check your connection and try again.' };
  }
}
