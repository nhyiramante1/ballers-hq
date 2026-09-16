Status: submitted

# Build 19 — EAS Update

## Implemented boundary

Build 19 includes Expo SDK 57's `expo-updates` native module (`~57.0.22`). The resolved Expo config
points at the existing EAS project, disables the native on-load check, keeps its launch cache wait
at zero, and uses the `fingerprint` runtime policy. The React root renders normally, then a headless
effect checks for an update, downloads it, and reloads into it. Disabled updates, no update, offline
launches, fetch failures, and reload failures never reject into or hold the application startup.

The `preview` build profile is pinned to the `preview` channel and the TestFlight/App Store
`production` profile to the `production` channel. A channel is embedded in its binary and cannot be
changed for that installed build. Runtime fingerprint matching is an additional, independent gate:
an update is offered only when its generated native fingerprint matches the installed binary.

`fingerprint` is intentional for this repository. EAS owns its auto-incremented native build
numbers remotely while the public app version is currently `1.0.0`; an `appVersion` policy would
therefore allow several binaries with different native code to share one runtime. Fingerprinting
changes when native dependencies or native configuration change, without requiring the owner to
remember a separate manual runtime number.

References read before implementation:

- [Expo SDK 57 Updates API](https://docs.expo.dev/versions/v57.0.0/sdk/updates/)
- [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)
- [Deploying updates](https://docs.expo.dev/eas-update/deployment/)
- [Rollbacks](https://docs.expo.dev/eas-update/rollbacks/)

## Publishing

Run commands from `apps/mobile`. Publishing is a production action and still requires the owner's
explicit authorization; none was run during this task.

1. Publish and verify the candidate on the internal channel:
   `eas update --channel preview --message "Describe the fix"`
2. After verification, publish the production update from the reviewed commit:
   `eas update --channel production --message "Describe the fix"`
3. If preview and production use identical environment variables and signing, prefer republishing
   the already-tested update rather than creating a second bundle:
   `eas update:republish --channel preview --destination-channel production`

The CLI records separate iOS and Android updates in one update group. The installed build still
selects by platform, embedded channel, and matching runtime fingerprint.

## Rollback

Use `eas update:rollback` for the interactive rollback flow. It republishes the previous update as
the newest update, or creates a rollback to the binary's embedded bundle when no prior update is
available. For an audited non-interactive rollback, obtain the latest bad update-group ID from the
EAS dashboard/CLI and run:

`eas update:rollback <bad-update-group-id> --non-interactive --message "Rollback: reason"`

To explicitly return a channel/runtime to the embedded Build 19 bundle, use:

`eas update:roll-back-to-embedded --channel production --runtime-version <build-19-fingerprint> --message "Return to embedded Build 19"`

Do not delete the bad update as a substitute for rollback: devices may already have downloaded it.
A rollback is itself a new update, so affected devices receive it on their next launch check.

## What may ship over the air

An update may contain JavaScript/TypeScript application logic and bundled assets that the existing
native runtime already knows how to load. Examples include copy, layouts, validation, navigation,
API-client behavior, and images/fonts consumed by already-installed native modules.

An update cannot safely add or upgrade a native module, Expo SDK, React Native, config plugin,
entitlement, permission, URL scheme/associated domain, bundle identifier, app icon/splash native
configuration, or other Info.plist/AndroidManifest/native project change. Those require a new EAS
build and store/TestFlight installation. Server and database changes are separate deployments and
are not delivered by EAS Update. With the fingerprint policy, publishing after a native change
targets a new runtime and therefore reaches no Build 19 device until a matching binary exists.

## TestFlight certification

Only a release build exercises the full Updates API; Expo Go and ordinary development builds do
not certify this path. On a Build 19 TestFlight installation, verify:

1. The EAS dashboard shows the binary on channel `production` with its Build 19 fingerprint.
2. With no update and with the phone offline, a cold launch reaches the normal first screen without
   waiting on or displaying an update UI.
3. After an authorized, visibly identifiable production update with the same fingerprint, cold
   launch renders the app, downloads the update, reloads once, and shows the changed marker.
4. A second cold launch does not loop or reload again.
5. A `preview` update reaches an internal preview build but not the TestFlight production build.
6. An update with a different runtime fingerprint is not offered to Build 19.
7. Deep links, sign-in, notifications, match loading, and offline/error launch behavior still work
   after the update reload.
8. Exercise rollback to the previous update (or embedded bundle) and confirm the next launch
   returns to that known-good marker.

## Verification

- Resolved public Expo config: correct EAS URL, `fingerprint`, `NEVER`, and zero cache wait.
- Focused update/config/linking checks: 3/3 files and 16/16 tests passed.
- Home/away chair regression checks: 2/2 files and 30/30 tests passed.
- Mutation probes failed at their intended assertions: changing the compatibility policy from
  `fingerprint` to `appVersion` failed 1/4 config tests; omitting the reload after a successful
  fetch failed 1/5 update-runtime tests. Both probes were restored before the final gates.
- Workspace typecheck: all four scoped workspaces passed.
- Release gate, run once after restoration: collection parity passed at 252 files; 252/252 files
  and 2,780/2,780 tests passed in 239.67 seconds.
- No `eas update`, EAS build, preview, deployment, production write, or migration was run.

Next owner: Codex New reviewer.
Required reasoning: Sol Medium under the active board protocol.
Immediate next action: independently review native/runtime compatibility, failure containment,
channel separation, publishing/rollback instructions, and the TestFlight checklist.
Following-stage blocker: reviewer acceptance and a new Build 19 binary are required before any OTA
update can reach TestFlight; publishing an update remains an owner-authorized production action.
