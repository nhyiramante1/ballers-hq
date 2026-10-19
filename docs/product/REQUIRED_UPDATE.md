# Required bundle updates (#302)

Branch: `codex-new/required-update`, based on `main` at `c841b58d`.
Reviewer: Claude OG, medium reasoning. Push the feature branch, then stop. This document is an owner runbook, not authorization to publish or change production settings.

## What ships

`apps/mobile/src/lib/bundle-sequence.ts` starts at `BUNDLE_SEQUENCE = 1`. Native API traffic sends:

```text
X-App-Bundle-Sequence: 1
X-App-Update-Id: <Updates.updateId of the running bundle, or embedded>
```

These accompany the existing native build/capability headers. The embedded marker is fixed; a downloaded-but-not-running update never becomes the running identity. The sequence is an integer that the owner increases for a required publication. Never reuse or decrement a published sequence, including for a rollback: publish the repaired/rollback source with a new, higher sequence instead.

The shared HTTP API, public build-policy fetch, and Better Auth traffic send identity and observe flagged responses, including error responses. Native poster display, prefetch, and native file downloads also send identity. Image/file SDKs do not expose response headers to this code; normal API/auth traffic drives the update signal. Web `/app` adds no new bundle headers and does not act on the flag.

Next's API-only proxy adds `X-Update-Required: 1` when an explicitly supplied, valid native bundle sequence is lower than `MIN_APP_BUNDLE_SEQUENCE`. Unset, zero, or malformed minimum means no requirement. Web and headerless legacy clients are never flagged. The proxy does not authenticate, reject, redirect, change a response body, or replace a status. Its Vary header includes sequence and client platform.

## Runtime behavior

- A flagged API response signals the mounted native update runtime without awaiting update work or altering the API result. One early signal is buffered if the runtime has not mounted yet.
- The required path bypasses the cold-open/30-minute foreground schedule and reuses `checkAndApplyLaunchUpdate`, the #294 banner controller, and `ballers-update-reload-attempt` in SecureStore. Cold, foreground, and required checks share one in-flight operation.
- If active and safe on Home, it checks, fetches, records the target, and reloads. If on a form/another route, with a focused input, or during a pending write, it still checks/downloads but shows the existing non-blocking "Update ready" banner with Restart. Drafts are not unmounted by the required check.
- Safety is checked against the current pathname, pending mutations, focused input, and AppState before restart and around asynchronous marker storage. Returning to safe Home triggers automatic restart; a one-second safety-only timer catches blur/write completion even without navigation. It does not poll the network. Background flags wait for activation.
- Banner dismissal can hide the notice but cannot cancel an already-required safe restart. Manual Restart retains its existing safety check. Automatic banner restarts are opted in only by a required flag; ordinary #294 deferred updates still require a tap.
- Concurrent/duplicate flags share work. After a target restart has been attempted, this runtime does not force it again. The existing persistent marker suppresses reloading the same target across JS restarts, including a failed native reload. A failed explicit/deferred restart retains the existing close/reopen advice, not an automatic retry button.
- Offline/check/download failure or no compatible update stays quiet. Another flagged response may retry after ten minutes; elapsed time alone does not launch another network check. This also covers a late failed download after the eight-second launch budget. A successful late download can auto-restart only after it becomes ready and the app is safe. Cleanup removes the signal subscription, safety timer, and reload authority.

## Owner: make a later publish required

First ship this protocol bundle through the normal reviewed release process with the minimum **unset**. A server cannot retrofit this behavior into phones still running a bundle from before #302; those phones must receive this support through their existing update mechanism first. Web is already current and is outside this protocol.

For the next must-have update:

1. In the exact commit that will be published, increase `BUNDLE_SEQUENCE` from `1` to `2` (then `3`, and so on). Use a number greater than every previously published sequence. Review and gate that commit. Do not bump package versions, native settings, or the app configuration just to make an update required.
2. Resolve the runtime from that release checkout before publishing. In PowerShell, from the repository root:

   ```powershell
   Push-Location apps\mobile
   (node ../../node_modules/expo-updates/bin/cli.js runtimeversion:resolve --platform ios | ConvertFrom-Json).runtimeVersion
   Pop-Location
   ```

   It must be `0b4273df76854eac2dc3fe993d7ef03aaaf4836d` for the existing build-20 iOS install. A different runtime requires its own release/native-build decision, not a higher server minimum.
3. With separate owner authorization, publish the reviewed commit through the existing EAS release workflow. Verify the update is actually live in the EAS dashboard, on the installed build's channel and exact runtime, for every platform/channel affected by the global minimum. Record its update/group ID and source commit. A completed local export is not a live publication. Prefer a controlled test device/channel before production.
4. **Only after that EAS publish is live**, open the Vercel dashboard and select the project serving `ball.nhyiramante.com`. Open **Settings > Environment Variables** (or **Environment Variables** in the project sidebar).
5. Add `MIN_APP_BUNDLE_SEQUENCE` with value `2`, or edit the existing entry using its three-dot menu. Select **Production** only for a production requirement. Do not add an `EXPO_PUBLIC_` prefix or change `CLIENT_MINIMUM_BUILD`; that older setting concerns native binaries, not JS bundles. Save. Leave Preview/Development unset unless deliberately testing them.
6. Vercel environment changes apply only to new deployments. Open **Deployments**, select the reviewed production deployment that includes this proxy, open its menu, choose **Redeploy**, select Production if prompted, and confirm only with owner approval. Wait until the new deployment is Ready and serving the production domain. Do not accidentally redeploy an older source revision without this protocol.
7. Verify the real header using an unauthenticated read-only endpoint. This is a verification example, not something this implementation run executed against production:

   ```powershell
   $taskUrl = 'https://ball.nhyiramante.com/api/client-policy'
   $taskOld = Invoke-WebRequest -Uri $taskUrl -Headers @{ 'X-App-Bundle-Sequence' = '1'; 'X-App-Update-Id' = 'embedded' }
   $taskOld.Headers['X-Update-Required'] # 1
   $taskCurrent = Invoke-WebRequest -Uri $taskUrl -Headers @{ 'X-App-Bundle-Sequence' = '2'; 'X-App-Update-Id' = 'verification' }
   $taskCurrent.Headers['X-Update-Required'] # absent
   $taskWeb = Invoke-WebRequest -Uri $taskUrl -Headers @{ 'X-Client-Platform' = 'web'; 'X-App-Bundle-Sequence' = '1' }
   $taskWeb.Headers['X-Update-Required'] # absent
   ```

8. On an authorized physical test phone already running the #302 protocol, confirm an ordinary API read triggers a check in-session. Idle Home should update without waiting 30 minutes. On a form, download must preserve the draft and show the ready banner; return to idle Home to restart. Repeat offline/failed fetch and reopen after an attempted reload to confirm no loop.

Vercel's [environment variable runbook](https://vercel.com/docs/environment-variables/managing-environment-variables) documents saving and redeploying. Expo's [SDK 57 Updates reference](https://docs.expo.dev/versions/v57.0.0/sdk/updates/) documents the running update ID and check/fetch/reload APIs. Existing [launch behavior](UPDATE_ON_LAUNCH.md) and [deferred banner](UPDATE_READY_BANNER.md) remain the underlying mechanisms.

## Disable or recover

Remove `MIN_APP_BUNDLE_SEQUENCE` (or set it to `0`) in the same Vercel environment, save, and redeploy an approved revision. This stops new flags after that deployment is live; it cannot cancel a download/reload already authorized inside a running session. An incorrect runtime/channel cannot be repaired by raising the minimum. Disable the requirement, fix and verify the compatible publication, then enable the correct new sequence. Never clear the SecureStore attempt marker to force a failing target into a reload loop.

## Evidence and limits

Validated locally on 2026-10-19:

- Focused identity, signal, transport/auth, runtime, banner, native image, and server tests: 12 files / 123 tests passed.
- Full fast suite: 423 files / 3,759 tests passed.
- All four workspace typechecks passed; collection parity: 481 files.
- Local iOS Metro/Hermes export passed (2,309 modules); generated output is outside the repository in the sibling `required-update-ios-export-final` directory. No publish.
- Actual local Next HTTP probe: lower/equal/newer/web/headerless/invalid sequence cases preserved status and body, with only the lower native case flagged. Unsupported POST remained 405 and carried the advisory flag. Only the public policy endpoint was called; no database/authenticated endpoint or production service was queried.
- Native/app/package/lock configuration unchanged. Actual SDK resolver output, from `apps/mobile`:

  ```powershell
  (node ../../node_modules/expo-updates/bin/cli.js runtimeversion:resolve --platform ios | ConvertFrom-Json).runtimeVersion
  ```

  ```text
  0b4273df76854eac2dc3fe993d7ef03aaaf4836d
  ```

The decision/runtime tests simulate the native SDK, timers, AppState and storage. The local export proves native module resolution, not actual phone behavior. No physical-device/simulator test, EAS publish, production deployment, Vercel setting change, or production database operation was performed. Claude OG reviews next at medium reasoning; owner approval plus the device/publication checks above are required before enabling the production minimum.
