# Update on launch (#284)

## Behaviour

- Production native builds with native updates enabled check for compatible updates before mounting the interactive app. Web, development builds and Expo Go bypass the gate. Optional channel metadata is no longer a separate veto (#295).
- The existing centred branded loading ball shows “Checking for updates…” followed by “Downloading update…” when an update is available. The native splash is explicitly released for either phase; fast operations need not leave a perceptible download frame.
- Waiting for initial activation, checking, fetching, recording the reload attempt and the reload fallback share **one eight-second hold**, not eight seconds plus another hold. Unknown/inactive initial AppState waits for the first active event rather than silently consuming the launch check. If activation arrives after the hold expired, the first check still runs non-blockingly with no automatic reload. See [the #295 investigation and recovery notes](UPDATE_GATE_FIX.md).
- Offline or failed SDK requests open the installed bundle within the hold. The native SDK now performs the network check itself, avoiding false negatives or hangs in a separate connectivity preflight. A download finishing after the deadline cannot initiate a JS reload; Expo can launch the cached update on the next cold start.
- A return after at least 30 minutes in the background can check again on untouched, idle Home. Before that foreground check the existing app is covered against touches and accessibility interactions, without unmounting its state. Short background transitions do not flash a loader.
- Foreground updates are deliberately conservative: after any touch in the current JS session, on another route, with a focused text input, or during a pending HTTP write, they defer to the next cold launch. This protects native share sheets, forms and actions whose drafts cannot be inferred from the URL alone. Reading or refreshing data does not itself block an otherwise eligible check.
- Reload eligibility is rechecked after asynchronous work and before calling the native reload API. Backgrounding or unmounting cancels the old gate's authority to reload.
- Before a reload, SecureStore records the downloaded update ID (or the rollback target). Repeated attempts for the same target are suppressed across JS restarts, including failed reloads. Missing or unavailable storage fails open to the installed app, not to an unguarded reload.

The deadline prevents late JS reload requests. Once `Updates.reloadAsync()` has been dispatched, the native request cannot be cancelled by JS; its normal successful behaviour replaces the runtime. If it rejects or never replaces the runtime, the gate releases by the original deadline and the persistent marker prevents repeated attempts.

Follow-up #294 adds a non-blocking banner for a download that outlasts this hold. It observes readiness without restoring automatic reload permission; the user may dismiss it or explicitly restart from idle Home. See [Deferred update banner](UPDATE_READY_BANNER.md) for safety, session dismissal and the #295 integration handoff.

## Compatibility

No dependencies, package/lock files, native configuration, runtime policy or channel changed. The actual SDK 57 resolver (normal frozen hoisted install, no fingerprint override) returns:

```text
0b4273df76854eac2dc3fe993d7ef03aaaf4836d
```

Resolver command, from `apps/mobile`:

```powershell
node ../../node_modules/expo-updates/bin/cli.js runtimeversion:resolve --platform ios
```

The native build's own channel remains authoritative: this change does not choose or switch channels. The first installation of this new gate still follows the older bundle's update behaviour; after this bundle is installed, later compatible updates use the new gate.

## Verification

Decision tests simulate the SDK and timers, not a live EAS publication. They cover compatible updates, rollback, no update, offline/error, hung network/check/fetch/storage/reload, late completions, persistent failure protection, the shared deadline, background cancellation, StrictMode cleanup, short/long foreground returns and mid-action deferral. Surface tests verify the download label, cold-child mounting and foreground accessibility cover. HTTP integration tests verify the mutation interlock releases even when a real API write fails.

No EAS update was published, and no physical iPhone or iOS simulator is available on this Windows host. Reviewer/device checks before owner-authorized publication:

1. Install this bundle on the intended existing-runtime native build through the owner's normal publication flow.
2. Publish a subsequent compatible test update to an isolated authorized channel/build, then cold launch once: confirm “Downloading update…” and the new bundle without a second manual open.
3. Repeat offline and with a throttled download: the installed app opens within about eight seconds; late download completion does not initiate another JS reload.
4. Leave untouched Home in the background for 30 minutes: resume to a covered check. Repeat after touching Home, with a share sheet or on a form: the session stays intact and defers to cold launch.
5. Confirm the native runtime and channel still match the intended installed build before any production publish.

Local verification artifacts are under `outputs/update-on-launch-validation/` and are not release inputs.

Validated on 2026-10-19: all 446 test files / 4,315 tests pass; the final focused gate/API run passes 88 tests. Collection parity finds all 446 files. Mobile, web, shared and database TypeScript checks pass, as does the local iOS Hermes export. The final runtime resolution remains the full `0b4273df…` value above.
