# Shipping an Android APK to a tester

**Written 2026-08-24 for the owner.** iOS and the App Store remain the priority; this exists so
one Android tester can get into the app. Everything below is verified against this worktree —
including the parts that differ from the generic advice.

The goal: **a signed APK, downloadable from a link, installable on one Android phone.**

---

## What is already true (checked, not assumed)

| Thing | State |
|---|---|
| Expo account | Logged in. `nhyiramante1s-team` owns the project |
| Project id | `6060896f-7791-46df-aa93-c51ef1d05818` |
| Android package | `com.nhyiramante.realballers` (from `packages/shared/src/config.ts`) |
| App version | `1.0.0` |
| Remote `versionCode` | **None. No Android build has ever been made** |
| Build profile | `android-apk` — added 2026-08-24, resolves to `buildType: apk`, `autoIncrement: true` |
| API the build talks to | **The real one.** `https://ball.nhyiramante.com` |

**On that last row**, because it is the one people get wrong: `match-api-provider.tsx` falls back to
mock only when `mode === 'mock'` or `__DEV__ && mode !== 'real'`. An EAS `preview`-family build is a
*release* build, so `__DEV__` is false and neither branch is taken. It goes to `SITE_URL`. Your
tester sees real squads and real matches, not the demo world.

---

## Why there is a dedicated `android-apk` profile

`preview` would have worked for **one** build and then trapped you.

`eas.json` sets `"appVersionSource": "remote"`, so EAS holds the `versionCode` on its servers, and
`eas build:version:get` currently answers *"No remote versions are configured for this project."*
The first build gets `versionCode 1`. `preview` has **no `autoIncrement`** — only `production` did
— so the second build would also be `versionCode 1`, and **Android refuses to install an APK over
one with the same or lower versionCode.** Your tester would be stuck on the first APK permanently,
with no error that explains why.

`android-apk` extends `preview` and adds `autoIncrement: true` plus an explicit `buildType: apk`.

---

## Build it

**1 · The working tree must be clean and match `origin/main`.**

EAS archives the working directory, so anything uncommitted goes into the build.

```bash
git status --porcelain
```

Empty output, and `git rev-parse HEAD` equal to `git rev-parse origin/main`. If they differ, stop
and sort that out first — an agent branch would otherwise ship unfinished work to a tester.

**2 · Build.**

```bash
cd apps/mobile && npx eas-cli@latest build --platform android --profile android-apk
```

EAS will offer to **generate an Android keystore**. Say yes. It will then queue a cloud build and
finish with a build page URL and a QR code.

**3 · Back the keystore up. Do this once, now.**

```bash
npx eas-cli@latest credentials --platform android
```

**This is the only irreversible step on the page.** Every future APK must be signed with this same
key or Android will refuse to install it over the tester's copy — they would have to uninstall
first, and any local state goes with it. EAS keeps the keystore, but export it and keep it
somewhere you control.

---

## Getting it onto the phone — the zero-infrastructure route

The EAS build page **is already a download page**. Send that link.

On the Android phone:

1. Open the link in Chrome and tap the download.
2. Android blocks it — the browser is not an approved installer. Tap through to
   **"Install unknown apps"** and allow Chrome.
3. Install. Revoke that permission afterwards if they like.
4. Play Protect may add a **"scan this app?"** prompt. Normal for a sideloaded APK.

**This is enough.** Everything below is optional polish.

---

## Hosting it on `ball.nhyiramante.com/android`

Only worth doing if you want a stable link to hand out repeatedly.

### Do not commit the APK

An APK is tens of megabytes of binary. In `apps/web/public` it enters git history permanently and
rides along in every Vercel deployment. Put it in blob storage — Vercel Blob is the least friction
here since the web app is already on Vercel — and keep the page pointing at it.

### The shape

- **APK** lives at an immutable, versioned URL:
  `…/calvin-ballers-android-1.0.0-<versionCode>.apk`
- **Page** at `ball.nhyiramante.com/android` always points at the newest one.

Never overwrite an APK at an existing URL — a cached old binary served under a new version number
is a genuinely confusing failure.

### What the page needs

- App name, version, `versionCode`, build date
- Download button
- The **SHA-256 checksum**, so the tester can confirm the file is intact:
  ```bash
  certutil -hashfile calvin-ballers-android-1.0.0-1.apk SHA256
  ```
- A plain warning that Android will ask permission to install unknown apps, and that this is
  expected
- A note that **updates are manual** — there is no auto-update on a sideloaded APK
- Somewhere to send feedback

**The page cannot be written before the first build exists** — it needs the real URL, the real
`versionCode` and the real checksum. Brief filed as **CV-127**.

---

## Tell your tester these three things

**Use Google sign-in.** Apple sign-in is deliberately hidden on Android, and the app treats a
Google account and an Apple account as **separate accounts** — signing in "the other way" on the
phone would land them in an empty second identity.

**No push notifications will arrive.** Not a device fault and not worth reporting.
`apps/web/src/server/push/notify.ts` filters delivery to `platform = "ios"`; Android tokens
register and are then never selected. So: no invites, no new-match alerts, no reminders. They must
open the app to see changes.

**Shared match links may open the browser instead of the app.** `app.config.ts` declares the
`autoVerify` intent filter, but the site does not yet serve `/.well-known/assetlinks.json`, so
Android will not verify the claim. The link still works — it just lands on the web page.

Beyond those three, treat anything odd as a real bug worth writing down: **no Android device has
ever run this app.** The business logic is shared with iOS and should behave, but keyboard
handling, the back gesture, navigation-bar spacing, font metrics, date/time pickers and drag
behaviour on the formation pitch are all platform surfaces that have had no testing at all.

---

## When you outgrow this

Sideloading is fine for one trusted tester. Once there are several, or updates get annoying,
Google Play's **internal testing** track is the destination: it takes an AAB (`buildType`
`app-bundle`, which is what `production` already produces), and testers install and update
normally through the Play Store with no security warnings.
