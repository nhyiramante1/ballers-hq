import { ApiClientError } from '@campus-ball/shared/mock';

/**
 * What a screen shows when a load failed, and how it decides.
 *
 * **This exists because two hooks were overwriting the cause of their own failures.**
 * `use-matches.ts` and `use-match.ts` both did:
 *
 * ```ts
 * setError(cause instanceof ApiClientError ? cause : new ApiClientError('not_found', 'Could not load matches'));
 * ```
 *
 * — which discards the real error *and* substitutes a code that is wrong. `not_found` says
 * the server looked and there was nothing there. A thrown `TypeError`, a SecureStore read
 * that failed, a bug in our own parsing: all three arrived at the screen claiming to be a
 * missing match. Because `isSignedOut` tests for `unauthorized`, the substitution also
 * guaranteed the signed-out branch could never fire for any of them.
 *
 * The owner hit exactly that on 2026-08-16: signing out left Home showing a bare "Try again"
 * button with no text, and Profile showing "Could not load your profile." — neither of which
 * says the one thing that was true and actionable, which is that you are signed out.
 *
 * This is the third instance of one shape in a single evening. CV-22 found the server
 * rethrowing unexpected exceptions into an unparseable 500; CV-26 found the QStash client
 * throwing a status code and discarding the body that explained it. **A layer that catches
 * an error it did not expect must not rewrite what it was.**
 */

/** Whether the only useful action is signing in. */
export function isSignedOutFailure(cause: unknown): boolean {
  return cause instanceof ApiClientError && cause.code === 'unauthorized';
}

/**
 * The sentence to put on screen.
 *
 * A contract error is already written for a person to read, so it is used as-is. Anything
 * else is unexpected, and the screen's own wording leads while the underlying message
 * follows in parentheses — the fallback alone is what made this undiagnosable, and the raw
 * message alone would put "Network request failed" where a sentence belongs.
 */
export function loadFailureMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ApiClientError) return cause.message;
  if (cause instanceof Error && cause.message.trim() !== '') {
    return `${fallback} (${cause.message.trim()})`;
  }
  return fallback;
}

/**
 * Whether the thing being asked for does not exist, or is not this viewer's to see.
 *
 * **Deliberately one predicate for both.** The server answers `not_found` for a match that
 * is absent *and* for a draft the viewer does not host, because telling somebody a match
 * exists but is not theirs is information the public poster is built to withhold. A client
 * that split those apart would reintroduce the leak the server closed.
 *
 * Added for CB-32: resolving a shared link by slug now throws `not_found` where scanning a
 * list used to return nothing, so the screen needs to tell that apart from a real failure —
 * a dead link should say the match is gone, not that something went wrong.
 */
export function isMissingFailure(cause: unknown): boolean {
  return cause instanceof ApiClientError && cause.code === "not_found";
}
