# Launch gate investigation and recovery (#295)

## What is known

The owner later saw the #286 header, so the reported phone did eventually apply
an update. This is not evidence of a permanently bricked update channel. No iOS
simulator or physical-device log capture is available on this Windows host. The
following diagnosis is based on code and test-driven native AppState/SDK
sequences, not a claim to have observed that phone's exact failure.

### Reproduced missed-check path

The old controller called `ready()` when its initial `isActive()` was false.
`LaunchUpdateGate` returned false for initial `unknown` or `inactive`. At the next
`active` event, the controller saw no 30-minute background interval and called
`ready()` again instead of checking. With native `checkAutomatically: NEVER`,
that cold launch made no update request.

The new regression cases failed against the old controller before implementation.
Null AppState is also covered, but is a safety regression case: the old runtime
treated null as active, whereas the fixed runtime waits for confirmed activation.
React Native documents transitional inactive states and legacy null startup
values in its [AppState reference](https://reactnative.dev/docs/appstate).

### Why labels can be missing, and why a later open can update

- `LoadingBall` holds the native splash; that splash normally releases after
  settlement or a five-second cap. The old gate explicitly released it only for
  downloading, not for checking. A quick check could therefore be entirely hidden.
- A successful fast download/reload need not render a visible frame before the
  native restart; a missing label alone does not prove no check happened.
- A fetch already in progress at the eight-second deadline continues natively,
  but the old JS gate revokes its automatic reload authority. Once cached, it can
  apply on a later **cold** launch. A late check that has not started a fetch does
  not imply that any update has been cached. This distinction is covered in the
  existing deadline tests.

Expo documents cached-download/next-cold-start behavior in its
[SDK 57 update API reference](https://docs.expo.dev/versions/v57.0.0/sdk/updates/#updatesfetchupdateasync).
The owner's eventual header appearance is consistent with that path; without
device logs, it cannot be distinguished conclusively from an earlier skipped
launch followed by a successful later check.

## Fix and guarantees

- Initial inactive, unknown, null, or background states retain a pending first
  check. First activation does not depend on a 30-minute background interval or
  idle-Home eligibility. A transient active/inactive flip before native work starts
  does not consume that first check.
- Activation and the blocking update work share the original eight-second hold.
  At seven seconds, only one second remains; the hold is not reset.
- If activation happens after the hold expired, the first check/fetch still runs
  without a blocking overlay or automatic reload, even on a form. Separate
  `canCheck` and `canReload` capabilities permit caching without interrupting use.
- Only confirmed active state may initiate native update work. Unmount/background,
  stale generations, and expired deadlines cannot authorize a late reload.
- Native `Updates.isEnabled`, platform, and development mode determine eligibility.
  A null informational channel string is not an extra veto. The app does not
  override the configured channel, URL, native automatic-check mode, or runtime.
- A separate `expo-network` preflight no longer prevents the SDK request because
  of an unknown/false-negative network state or a probe failure/hang. Offline SDK
  errors remain bounded and fail open to the installed app, with a new cold mount
  retrying normally.
- The persisted target marker is unchanged. It prevents repeating the same reload
  attempt; it does **not** prevent checking or fetching, and does not block a
  different target. Tests verify both properties. It is not cleared blindly.
- The native splash is released for checking as well as downloading. No artificial
  minimum display delay is added.
- `[launch-update]` console diagnostics record eligibility, native state, channel,
  runtime/update ids, phase transitions, check budget, result, and elapsed time.
  They contain no account data and are not uploaded by this change.

## Recovery for phones already running #284

Publishing this JS fix cannot remotely execute code on a phone whose old gate
never makes a request. Its installed checker must first fetch the fix, or the
phone needs a replacement native binary. In this particular report, the eventual
header appearance means the phone already demonstrated a working update path.

1. **If a download completed late:** after giving it time online, fully quit and
   reopen the app. Merely backgrounding/resuming is not a cold start. A successfully
   cached compatible update is eligible for the native launch selection; no
   reinstall is needed for this path.
2. **If the old cold launch keeps skipping checks:** an existing #284 alternate
   path is to cold-open signed-in Home, leave it untouched (no taps, focused input,
   or pending writes), background it for at least 30 minutes, then resume. Its old
   foreground gate can check then. This is conditional, not guaranteed: prior
   interaction permanently disqualifies that JS session, and its network/storage
   failures or reload marker may still defer application.
3. **If neither path obtains the fix:** use an owner-authorized replacement native
   build with the corrected gate embedded. Do not claim an OTA can force a skipped
   client to fetch. No such build or publication is performed by this card.
4. **Do not make reinstall the default remedy.** It loses cached updates and only
   helps if the binary it reinstalls embeds a working checker. Keychain-backed
   SecureStore values can survive iOS reinstalls, so reinstall is not a reliable
   way to clear the reload marker. See Expo's
   [SecureStore persistence documentation](https://github.com/expo/expo/blob/main/docs/pages/versions/unversioned/sdk/securestore.mdx).

## Verification and handoff

Before-fix evidence: `outputs/update-gate-fix-validation/before-fix.log` contains
four failing cold-activation/deadline regressions. The corrected focused set
passes 64 tests. It includes the actual `LaunchUpdateGate` effect wired to simulated
iOS AppState/SDK functions, not only a stand-alone controller: unknown/inactive/null
to active, null channel metadata, splash release, marker persistence, offline
retry, and late-fetch no-reload are exercised. Other tests cover late activation,
StrictMode/stale work, unmount, long/short foregrounds, and mutation/form safety.
The passing simulated SDK trace is captured in
`outputs/update-gate-fix-validation/native-wiring-final.log`; regenerate it with
`--reporter=verbose --disableConsoleIntercept` to retain console diagnostics.

Native configuration, dependencies, package/lock files, and update channel remain
unchanged. The required runtime is `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`;
validate it with the normal installed SDK resolver before any authorized publish.

No device/simulator run, merge, or publication is claimed. On a release device,
capture `[launch-update]` logs while cold opening online, offline, and with a
throttled fetch. Compare mounted runtime/update ids and check budget/result with
the intended release, rather than inferring success solely from a visible label.

Reviewer: Claude OG, high reasoning. #294 remains a separate follow-up: observe
late download completion and expose the non-blocking downloading/ready banner
with explicit Restart/dismiss. This fix deliberately does not auto-reload late
downloads or introduce that banner. Keep read/cache permission separate from
reload permission when adding it, and retain generation, marker, and action-safety
checks.
