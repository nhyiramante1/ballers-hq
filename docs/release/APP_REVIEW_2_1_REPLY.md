# Guideline 2.1 — Information Needed: the reply, and the one thing to fix before sending it

**Apple's message, 2026-08-26 7:44 PM.** This is an *information request*, not a rejection. Build 13
**Superseded 2026-09-07: the submission was rejected.** App Store Connect shows *1.0 Rejected —
2.1.0 Performance: App Completeness*. There is no queue position left to protect and no reply that
resumes anything: **a new build must be submitted.** The original note below assumed the app was
merely awaiting information, which was true when it was written and is not true now.

---

Production check-ins require location verification.

**The Notes already submitted to App Review say check-in works from anywhere. As of now that is
false, and a reviewer following those Notes will hit a failure.**

The submitted text reads: *"During review the venue check is relaxed so check-in can be exercised
from anywhere."* With the flag off, the server enforces the real radius, so a reviewer taps
**Check in**, grants the location permission Apple explicitly wants to see exercised, and gets
**"Too far from the venue."** They were told it would work. That is the shape of a 2.1 follow-up
rejection, and it is one environment variable away from being avoided.

**Superseded 2026-09-01 — the flag now goes the other way.** Two things changed: CV-143 gave the
demo its own client-side bypass, so a reviewer can check in from the guest world regardless of the
server; and a reviewer signing in with their own Apple ID gets an empty account with no squad and
no match, so they could never reach a real-account check-in whatever this flag says. The on-site
geofence pass has also been run. **Leave it `false`** — that is the correct production setting, and
it is what lets the owner record a genuinely verified check-in at the `Test Pitch` venue.

### The demo world geofences too, and this was always true

`createMockApi().checkIn` refuses with `outside_checkin_radius` when the device is further from the
fixture venue than its radius — **the guest world runs entirely on the device and has no bypass**,
so the server flag does nothing for it. The venue coordinates are in Grandville, Michigan.

So the Notes' promise holds only on the **real-account** path with the flag on. The reply below
tells the reviewer exactly that, rather than repeating a claim that does not survive contact.

---

## ✅ Resolved — the providers question is closed

**Google and Apple, both confirmed working on device by the testers.** Owner, 2026-08-27. GitHub is
in `auth.ts` but gated behind env vars that are not set, so it is not live — and the reply below
never mentions it. Item 4's claim that Sign in with Apple works is accurate as written; no change
was needed.

## ⚠️ Before you paste item 2 — two things TestFlight can contradict

The device list in item 2 is built from the TestFlight tester table, and **Apple can see that same
table.** Two details there do not say what a casual reading suggests:

**iPhone 13 Pro Max is on build 11, not build 13.** Every other device is on 13. Listing it among
devices tested on the build under review would be checkably false, so it is stated separately as
an earlier build rather than dropped — dropping it would be tidier and less honest.

**Three devices show installed with zero sessions in TestFlight** — iPhone 16, iPhone 12 Pro Max,
iPhone 15 Pro. **The owner confirmed on 2026-08-27 that all testers used the app and signed in
successfully**, so item 2 says that plainly. The session counter is not a complete record of use —
it misses short sessions and lags behind — and the owner's direct knowledge of what their own
testers did outranks it. Worth knowing the discrepancy exists in case a reviewer raises it: the
answer is that those testers used the build and the counter did not capture it.

---

## Item 1 — the screen recording

**You have to record this on a physical iPhone.** It cannot be a simulator and it cannot be the
web preview. Apple wants one continuous capture that starts at the app icon.

**Record the check-in on a real account at the `Test Pitch` venue, with
Production check-ins require location verification.
verified check-in on camera, with no "location not checked" caveat to explain. The reviewer's own
path is still the demo, which has its own client-side bypass and is unaffected by that flag.

### Shot list, in order — this covers every bullet Apple listed

1. **Launch from the home screen.** Tap the icon; let the splash and the entry screen appear.
2. **Sign in with Apple** — the account creation and login flow, in one tap. *(Apple's bullet:
   account registration and login.)*
3. **Home** — the match list. Open the next match.
4. **RSVP** — tap "I'm in", show the confirmed count move.
5. **Lineup** — open it, show the formation, drag one player to another position.
6. **Check in** — tap it, and **let the iOS location permission dialog appear on camera**, then
   allow it and complete the check-in. *(Apple's bullet: prompts requesting sensitive data. This is
   the single most important shot in the recording — do not skip or pre-authorise it.)*
7. **User-generated content and moderation** — the two mechanisms Apple names explicitly:
   - open a player's profile → **Block** that player,
   - then **Report this squad** (Squad tab) or report a player, and submit one.
8. **Guest mode** — go back to the entry screen and tap **Browse as guest**, to show the reviewer
   the no-account route exists.
9. **Account deletion** — Profile → Account → **Delete account**, and complete it. *(Apple's
   bullet, and they check for it specifically.)* Do this last, on a throwaway Apple ID, since it
   ends the session.

**There is no purchase or subscription flow to record** — the app has no paid content at all.

---

## ⚠️ 2026-09-07 — a new build is being submitted, and the reply must say so

**The recording was made on 1.0.0 build 18, not on build 13.** Build 18 contains work that build 13
does not — the blocked-player badge, `Account → Blocked players`, ten-point ratings and the
who-rated-you screen all appear in the video. **A reviewer opening build 13 would not find them.**

**So build 18 is submitted and the review restarts.** That was avoided for as long as the plan was
to record on the build already in the queue; once the video showed a newer binary, the mismatch
became the larger risk — and build 13 also still carries the blocking defects CV-156 and
CV-164…CV-169 exist to fix. **Shipping it would ship those.**

The earlier warning in this file — *"do not upload a new build"* — applied to that older plan and no
longer does.

## Items 2–7 — paste this into the App Review reply

> **2. Devices and operating systems tested**
>
> The build under review is **1.0.0 build 18**. The app has been distributed through TestFlight to
> an internal group across successive builds and installed on the following physical devices:
>
> — iPhone 17 Pro Max, iOS 26.5.2
> — iPhone 17, iOS 26.6
> — iPhone 16, iOS 26.6
> — iPhone 15 Pro, iOS 26.5.2
> — iPhone 15, iOS 26.5
> — iPhone 12 Pro Max, iOS 26.5.2
>
> Every device above was used by its tester, and account sign-in was confirmed working on each
> one. Both authentication methods the app offers — Sign in with Apple and Sign in with Google —
> were exercised successfully across this group. The most extensive end-to-end testing was done on
> iPhone 17 Pro Max, iOS 26.5.2.
>
> An earlier build was also installed and used on iPhone 13 Pro Max, iOS 26.6.
>
> Build 18 itself has been installed and exercised end to end on iPhone 17 Pro Max, iOS 26.5.2,
> which is the device the attached recording was made on.
>
> This is an iOS-only submission; there is no Android build in review.
>
> **3. Functions and target audience**
>
> Calvin Ballers organises recreational pickup football (soccer) for a group of friends who play
> together regularly. The problem it solves is attendance: a pickup game dies when nobody knows
> whether enough people are actually coming. One person calls a match at a time and place; the
> squad RSVPs; the match "locks" once enough players confirm, and the app then generates two
> balanced teams from the confirmed roster and reminds everyone before kickoff. Players check in at
> the venue so the group builds an honest record of who actually turns up, which feeds a
> reliability mark on each profile.
>
> The audience is adult amateur players in one social circle, not the general public. There is no
> paid content, no advertising, no subscription, and no in-app purchase of any kind.
>
> The name refers to the neighbourhood the group plays in. **The app is not affiliated with,
> endorsed by, or connected to Calvin University or any educational institution**, and it says so
> in the app and on the website.
>
> **4. Setting up and accessing the main features**
>
> **No account is required to review the app.** On the first screen tap **"Browse as guest"**. That
> opens the complete product against a fictional squad — every screen and every action is reachable,
> with pre-populated matches, players and lineups. We provide no username and password because the
> app has no password login: authentication is **Sign in with Apple and Google only**, so there is
> no credential that could be typed into the sign-in fields.
>
> **Sign in with Apple** works with your own Apple ID in one tap and creates a real account.
>
> **One feature needs a note, and it is the reason to use the demo.** Check-in is
> location-verified: the app confirms the player is at the match venue. **Please check in from
> "Browse as guest".** The demo relaxes that verification, so check-in completes from anywhere, and
> the app states on screen when a check-in was recorded without a location check.
>
> **You will see a message saying the check-in was recorded without a location check. That is
> deliberate, and the location permission is genuinely used.** The app requests the permission,
> reads your position, and sends it with the check-in — every time, including in the demo. What the
> demo relaxes is only the *comparison* against the venue, because the venue is fictional and sits
> at fixed coordinates in Michigan that no reviewer will be standing on. Rather than silently
> accept the check-in, the app states on screen that the location was not verified. In production
> the same message appears only when an administrator has relaxed the check, and never otherwise.
>
> **Signing in with your own Apple ID creates an empty account** — no squad and no matches — so
> there is nothing there to check into. That is correct behaviour rather than a fault: this app has
> no auto-join, and a new player joins a squad by invitation or by search. The guest world exists
> so the whole product can be inspected without that wait.
>
> **This is a group app, and one reviewer cannot manufacture a group.** A match locks only when
> enough separate people confirm; teams are generated from a confirmed roster; reminders fire on a
> schedule before kickoff. The guest world exists precisely so all of that can be inspected without
> a second person or a wait.
>
> **Account deletion** is in the app at Profile → Account → Delete account. It removes the account
> and its data, and the session is refused immediately afterwards.
>
> **5. External services used**
>
> | Service | Purpose |
> |---|---|
> | Vercel | Hosting for the web app and the API |
> | Neon (PostgreSQL) | The application database |
> | Better Auth | Authentication, using Apple and Google OAuth as the identity providers |
> | Apple Push Notification service (APNs) | Match notifications, sent directly |
> | Upstash QStash | Scheduling the pre-kickoff reminders |
> | Expo / EAS | The build toolchain for the app itself |
>
> There are no data providers, no payment processors, and no AI services. Notifications are
> match-related only — a match filling up, a lineup becoming final, a reminder before kickoff.
> There is no marketing push.
>
> **6. Regional differences**
>
> There are none. The app behaves identically in every region and is available in English only.
> Kickoff times are rendered in the squad's own time zone, which is the only locale-dependent
> behaviour and is not a difference in features or content.
>
> **7. Regulated industry or protected third-party material**
>
> Neither applies. The app is not in a regulated industry, contains no protected third-party
> material, and uses no licensed content. All artwork and copy are original to the app. It is not
> affiliated with any institution, and it collects no payment.

---

## After sending

- Add the same text to **App Review Information → Notes** so future submissions carry it, which is
  what Apple asks for in the last line of their message.
- Leave **"Manually release this version"** selected.
Production check-ins require location verification.
  geofence test before releasing.

## Not fixed by this reply, and worth knowing

**Build 13 does not contain the sign-out fix.** The stored session cookie is written with
`WHEN_UNLOCKED` keychain accessibility in that binary, so a reviewer whose phone locks between
sessions can be silently signed out and land back on the entry screen. It is fixed on `main` and
ships in the next build. It is a risk to the review, not a certainty — and shipping a new build now
would restart the queue, which is the more expensive outcome. Flagged so the decision is yours.
