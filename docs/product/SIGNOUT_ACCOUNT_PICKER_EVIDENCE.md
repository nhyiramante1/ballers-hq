Status: submitted

# Sign-out account picker — author evidence

## Finding

Ballers sign-out is clearing the application session. Better Auth 1.6.27 deletes the durable
session and expires its cookie on `/sign-out`; the installed Expo client also clears its persisted
cookie and session cache before and after that request. The remaining Google browser session is
separate. With no OAuth prompt configured, Google is allowed to reuse its last account silently,
which makes a successful Ballers sign-out look like an immediate sign-in and prevents switching.

## Correction

The configured Google provider now sets `prompt: "select_account"`. Better Auth forwards that
option to Google's authorization URL for both web and native Expo sign-in, so every new Google
round trip presents Google's account chooser. GitHub and Apple configuration are unchanged.

This is a server-only configuration change. It needs a normal main deployment after review; it
does not alter the iOS client, runtime `0b4273df`, or any App Store build.

## Evidence

- The provider test pins the complete configured Google option.
- The same test constructs the installed provider's signed-out authorization round trip and
  verifies `https://accounts.google.com/o/oauth2/v2/auth` carries `prompt=select_account`.
- Focused validation passed: 1 file, 22 tests.
- Next route generation and the scoped web TypeScript check passed.
- A live chooser was not invoked from this author worktree because doing so requires deployed
  OAuth callback state. After the reviewed server change deploys, the acceptance check is: sign
  out on desktop Chrome, iPhone Safari, and the iOS app, tap Google, and observe the chooser before
  selecting an account.

## Review boundary

Review the Google-only provider option and authorization-URL witness. No production environment,
session lifetime, cookie implementation, mobile storage, or deployed build was changed.
