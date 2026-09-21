# Build 19 — submission checklist

Build 18 was rejected on 2026-09-10 under Guideline 4.4 (widgets) for an app that has none. The owner
chose not to argue it further: build 19 replaces 18, with the only widget-related thing in the binary
removed. Everything else about the listing carries over from
[`APP_STORE_SUBMISSION_ANSWERS.md`](APP_STORE_SUBMISSION_ANSWERS.md).

## Done

- [x] **Server first.** Feature line merged to `main` at `ffc7231` (2026-09-21) and deployed by Vercel.
      Migrations `0019`–`0024` run on production by the owner.
- [x] **WidgetKit link removed from the source.** The kickoff picker is our own React Native sheet
      (owner-approved 2026-09-21); `@expo/ui` is excluded from autolinking, and iOS autolinking resolves
      35 native modules with no Expo UI among them.
- [x] **Dev build** on the owner's iPhone looks good (2026-09-21).
- [x] **EAS builds from Windows work.** `pnpm-workspace.yaml` lists the macOS embedded-postgres
      packages; `apps/mobile/.fingerprintignore` makes the Windows and EAS runtime versions agree.
- [x] Gate on `ffc7231`'s parent: 253 files / 2,797 tests, typecheck clean.

## Owner — before the build

- [ ] Confirm production migrations: the dev build on a real account loads Home and a match, or
      `pnpm --filter @campus-ball/db migrate` reports nothing to apply.

## Production build

- [ ] From `C:\Users\nhyir\Experiments\campus-ball-og\apps\mobile`, on a clean tree at `main`:
      `npx eas-cli@latest build --profile production --platform ios`. The build number auto-increments
      remotely and should come out as **19**.
- [ ] **Claude OG: confirm the built binary no longer links WidgetKit** — download the `.ipa`, and check
      the main executable's load commands for `WidgetKit.framework`. This is the claim the review
      notes make, so it is verified on the binary, not the source.
- [ ] `npx eas-cli@latest submit --platform ios --latest`, then wait for App Store Connect processing.
- [ ] TestFlight install on the owner's iPhone: a fresh install and an update over build 18. Smoke:
      sign in with Apple and Google, Home, one squad-vs-squad match, Call a match with the new picker,
      check in at Test Pitch.
- [ ] **Do not publish an EAS update** until 19 is approved. The first update is its own decision.

## Recording

Production check-ins require location verification.
- [ ] Record on the **TestFlight build 19** by following [`RECORDING_DIRECTIONS.md`](RECORDING_DIRECTIONS.md).
      A physical iPhone, one take, from the home screen.
- [ ] Upload it as an unlisted link (YouTube, Vimeo, Dropbox or iCloud).

## App Store Connect

- [ ] Version 1.0 → **Build**: remove 18, add 19.
- [ ] **App Review Information → Notes**: replace with the text below, with the video link filled in.
- [ ] App Privacy: **no change**. Match titles and notes fall under the existing Other User Content,
      cross-squad ratings under the ratings already declared, and EAS Update collects no user data.
- [ ] Screenshots: optional. The existing ones are still accurate for the core flow.
- [ ] Keep **Manually release this version**.
- [ ] **Submit for Review**, then request an expedited review at
      <https://developer.apple.com/contact/app-store/?topic=expedite>. The reason: the intramural
      season this app organises is under way, and the previous build was held for a widget the app
      does not have.

### Notes — paste this

> **No account is needed to review this app.** On the first screen, tap **"Browse as guest"**. That
> opens the complete app against a fictional squad — every screen, every action, nothing real.
>
> If you would rather use a real account, **Sign in with Apple** works with your own Apple ID in one
> tap. We provide no username/password because the app has no password login: Apple and Google are
> the only sign-in methods.
>
> **New in this build: squad-vs-squad matches.** In the guest world, open **Riverside FC vs
> Knollcrest United** from Home. Each squad confirms its own players and controls whether its lineup
> is shared with the other squad.
>
> **About the previous review (Guideline 4.4):** this app has no widgets, app extensions, App Clip or
> watch app. Build 18 linked WidgetKit only indirectly, through a UI library used for its date picker.
> That picker has been replaced, and this build does not link WidgetKit.
>
> **What a single reviewer cannot produce, and why:** this is a group app. A match locks when enough
> people confirm, teams are generated from a confirmed roster, and reminders fire on a schedule
> before kickoff. One person cannot manufacture a second player, a lock, or a scheduled
> notification. The guest world is pre-populated so all of it can be seen without waiting.
>
> **Location** is requested only when a player taps Check in, and only to confirm they are at the
> match venue. It is never collected in the background. In the guest world, check-in works from
> wherever you are, because the data is fictional. On a real account the venue check is enforced.
>
> **Account deletion** is in the app: Profile → Account → Delete my account.
>
> **Notifications** are match-related only. There is no marketing push.
>
> A screen recording of the core flow, reporting and blocking, the location prompt and account
> deletion, on this build: **[video link]**
