# The App Review screen recording — directions

For Apple's Guideline 2.1 item 1. The written answers to items 2–7 are in
[`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md).

> **Build 19 update, 2026-09-18.** Re-record rather than reuse the older video. The submitted app
> now has squad-vs-squad matches and a materially different match screen; showing the old UI would
> make the reviewer wonder whether the video belongs to the binary in front of them. This take
> shows only the SVS facts a normal player needs: the two squads, each squad's lock progress, the
> accepted challenge, the shared match card, lineup privacy, and the roster split. It deliberately
> does not tour every manager or result feature.

> **Rewritten 2026-09-01. This is the third version and the plan changed twice**, both times
> because the owner pushed back on it. The earlier versions are recorded here because each is wrong
> in a way that costs a take.
>
> **v1 had you film your live account** — create a real match 25 minutes out, add players, generate
> a lineup. That meant either an empty match demonstrating nothing, or real people's data in a
> video sent to Apple, which the same document forbade three sections later.
>
> **v2 moved everything into the demo.** Better, and still not right: the demo relaxes the venue
> check, so the check-in ends with *"Recorded without a location check"* — which, seconds after a
> reviewer grants location permission, reads as *the app asked for my location and did not use it*.
> That is the 5.1.1 concern Apple's own message raised.
>
> **v3, the owner's idea, removes the problem instead of explaining it.** A venue at his own
> address means the check-in **verifies for real**, on camera, with nothing to caveat. The demo
> still carries everything that needs other people in it.

---

## The split, and why each part is where it is

| Apple asked for | Filmed in | Why |
|---|---|---|
| Typical flow through core features | **Demo** | A populated squad-vs-squad match, lineup, RSVP and matches in multiple states |
| User-generated content, reporting, blocking | **Demo** | Fictional people to block and report |
| Registration and login | **Real account** | The demo has no account to create |
| Prompts for sensitive data (location) | **Real account, at Test Pitch** | Verifies genuinely — no caveat to explain |
| Account deletion | **Real account** | The demo has no account to destroy |
| Purchase / subscription flows | — | The app has none |

---

## ⚠️ Two things to set before you touch the phone

Production check-ins require location verification.

**Not optional, and it is the opposite of what earlier notes said.** The bypass is global —
`check-in.ts` sets `verificationSkipped: args.bypassGeofence === true` — so with it **on**, your
check-in reports "recorded without a location check" *even standing on the venue*. The whole point
of Test Pitch is a verification that actually runs.

**Turning it off is safe now**, for a reason worth understanding: a reviewer signing in with their
own Apple ID gets an **empty account** — `ensureLegacySquadMembership` has no non-test callers, so
there is no auto-join, no squad and no match. They could never reach a check-in on a real account
whatever this flag says. It only ever governed you and the testers, and the testers are not using
the app right now.

The reviewer's own check-in path is the demo, which has its **own** client-side bypass (CV-143) and
is unaffected by this flag.

### 2. Test Pitch — confirmed active 2026-09-18

Inserted into production from the owner's plus code `fictional-campus-grid` → `fictional-campus-grid`:

```
Test Pitch · Grand Rapids · 0.0000000, 0.0000000 · radius 250m
```

Venues are plain rows, so this needed **no build**. It sits about 0.5 km from the existing Calvin
University venues, which is the corroboration that the decode is right.

A read-only production check on 2026-09-18 confirmed that this exact existing row is active. No
second venue or database write is needed. Before the take, open **Call a match** once to confirm
`Test Pitch` appears in the venue list on the submitted build.

**Repeatedly verified on device by the owner**, so treat a check-in failure as unexpected rather
than likely. The server refuses when GPS accuracy is worse than the venue radius; if it ever does
say *"not precise enough"*, stand near a window or step outside, or the radius can be raised.

---

## 📱 Device prep

- **A physical iPhone.** Not a simulator, not the web preview — Apple rejects simulator captures.
- **A throwaway *Google* account — not an Apple ID.** Owner, 2026-09-06: creating a second Apple ID
  failed repeatedly. **The app signs in with Google as well as Apple**, both confirmed working on
  device by the testers, and a throwaway Google account takes about two minutes. Film the Google
  flow; your real Apple-linked account is never touched.

  This costs nothing with Apple. Their requirement is *"account registration, login, and account
  deletion flows"* — not a particular provider — and Guideline 4.8 asks only that Sign in with
  Apple be **offered**, which it is: both buttons sit on the sign-in screen and will be visible in
  the shot.

  **Do not sign in with your own Apple ID for this take.** Deletion anonymises in place and there
  is no restore path in the product: `accounts` and `sessions` rows are deleted outright, the
  profile is tombstoned, and hosted matches are transferred or cancelled. Signing back in afterwards
  gives a fresh empty account — not your squads, ratings, OG badge or founding-member status.
- **Reset Location & Privacy** — Settings → General → Transfer or Reset iPhone → Reset. If this
  phone has ever granted the app location access, **the dialog will not appear again** and the shot
  Apple actually asked for shows nothing. Do it before the take, and do not open the app until you
  are recording.
- **Do Not Disturb on.** A banner mid-take means starting over.
- **Portrait, rotation locked. Battery above 50%** or plugged in.
- **Start from the home screen, app closed.** Apple asked for capture starting at the icon.

### No pre-flight setup — rewritten 2026-09-07, the owner's plan

**Everything happens on camera, in one pass.** The previous version had you build a squad and match
*before* recording and then sign in on video — which filmed a **login into a populated account, not a
registration.** Apple asked for *"account registration"*. A brand-new account shows the profile-setup
dialog; a pre-seeded one never does.

**Nothing here is off-brief.** Apple's first bullet is *"typical flow through core features"*, and
calling a ball is the core feature. Creating the squad and match on camera is evidence, not padding.

**Verified in the code before committing to a single take:**

- **The host is auto-RSVP'd and verified** — `service.ts:735-740` inserts the creator with
  `rsvp: "in", isVerified: true`, which is exactly what `canCheckIn` requires. No RSVP step to film.
- **A new match is `filling`, never a draft** — *"calling a ball is the publish action"*
  (`service.ts:731`). Check-in refuses drafts; this cannot be one.
- **Check-in opens 30 minutes before kickoff.** Set kickoff **~25 minutes out** and check-in is
  already open when you get there.

---

## 📤 After the take — how the video reaches Apple

**Not previously written down, and worth knowing before you finish rather than after.**

**Reply in Resolution Center. Do not upload a new build.** The app stays in review and resumes when
you reply; a new binary restarts the queue. This is the one hard rule here.

**Length: there is no published Apple limit.** This flow lands around five to eight minutes, which
is unremarkable. Keep it tight, but never rush a shot to hit a number — an ambiguous shot costs more
than a long video.

**Size is the real constraint, not length.** App Store Connect caps attachment size, and a
multi-minute 1080p screen recording is likely to exceed it. **Have an unlisted link ready** —
YouTube unlisted, Vimeo, Dropbox or iCloud — and paste the URL into the reply. Apple accepts a link
and it removes the question entirely. If the file attaches directly, fine.

**Do not trim or stitch it.** A cut video reads as edited-around, which is the impression the
one-take rule exists to avoid. If a take goes wrong, re-record rather than repair.

The iOS screen recording lands in Photos as `.mp4`/`.mov`, which is what you want.

## 🎬 The take

One continuous recording, starting at the home screen with the app closed. Do not cut. Pause about a
second on each screen before acting; a fast tap reads as a skipped step.

| # | Shot | Watch for |
|---|---|---|
| 1 | Launch from the home icon | Let the splash and entry screen fully appear |
| 2 | **Browse as guest** | The `DEMO · FICTIONAL DATA` chip is visible — your honesty, on camera |
| 3 | Open **Riverside FC vs Knollcrest United** from the hero card | Pause on the two lock-progress rows, then the compact matchup/head-to-head card and one-line accepted-challenge bar |
| 4 | Scroll through **Lineup** and the squad rosters | Show that the opponent controls its lineup privacy and that Riverside and Knollcrest have separate roster headings. Do not change RSVP for the take |
| 5 | **Edit lineup** → drag one player sideways | The insertion preview shows where it will land; save and return to the match |
| 6a | Open a player → **Report** → submit it | Report **first**. An opened form is not a mechanism — submit it |
| 6b | Back, open a **different** player → **Block**, confirm | You are returned to the list automatically |
| 6c | Pause on the **blocked badge** on that player's row | It appears immediately. Proof the block took effect |
| 6d | **Account → Blocked players** → show the row, do **not** unblock | Apple wants block management discoverable |
| 7 | Rate the completed match | It is in Recent, marked as played |
| 8 | **EXIT** on the demo chip → entry screen | Shows the demo is a mode, not the whole app |
| 9 | **Sign in with Google**, brand-new account | Both provider buttons on screen first. **Let the profile-setup dialog play** — this is the registration Apple asked for |
| 10 | **Create a squad**, then **call a match** at Test Pitch, kickoff **~25 min out** | Core-feature evidence, and it builds what shot 11 needs |
| 11 | **Check in** → let the location dialog appear → **Allow** | It verifies for real. No caveat to explain |
| 12 | **Delete the account** — five screens, below | **Last.** It ends the session |

**Shot 11 is the frame the whole reply rests on.** On playback, confirm the iOS dialog is actually
visible. **If you see "Recorded without a location check", the bypass is still on** — stop, turn it
off, redeploy, and re-record.

### The SVS stopping point

Stop after the lineup and roster split. Do **not** turn the recording into a tour of challenge
creation, decline/cancel states, per-squad minimum editing, two-chair management, result disputes,
or rating consent. Those features remain in the build, but the reviewer only needs enough to see
that this is one match between two independently managed squads and that each side controls what it
shares. The shorter path also leaves time for the reporting, blocking, location, and deletion
evidence Apple explicitly requested.

### Shot 3: the match shown first may not be the nearest one

`orderMatches` sorts by status before kickoff and `locked` outranks `filling`, so the hero card can
be a match days away while a nearer one sits below it. It does not matter which you open for shots
3 and 4 — any match with a generated lineup works. **Filed as a real bug for after approval:**
leading with a match five days out is wrong for an app whose question is "is there a ball on
tonight", but changing match ordering affects every user and deserves a brief, not a patch into a
binary about to be submitted.

### Shot 12 in full, because "delete account" is five screens and stopping early does not count

1. **Profile** → **Account** → scroll to the bottom → **Delete my account**.
2. The confirmation screen appears, headed *"Delete your account"*. **Tap the acknowledgement row**
   — *"I understand this cannot be undone."* **It is a checkbox, and the red button does nothing
   until it is ticked.** This is the step most likely to make the app look broken on camera.
3. Tap the red **Delete my account**.
4. Wait for the **"That is done"** screen. It lists what happened to anything you were hosting, so
   your Test Pitch matches appear here — which is a bonus: it shows the deletion cascading. **This
   screen is the proof.** Stopping at the confirmation shows an intent to delete, not a deletion.
5. Tap **Done**. You land back on the entry screen, signed out.

**What is destroyed is the Calvin Ballers account, not the Apple ID.** The Apple ID signs in again
fine — it just creates a new, empty account.

---

## 🚫 Do not film

- **Other people's real data.** This is why the tour runs in the demo: the fictional world is safe,
  your live squad is not.
- **The dev menu, Expo tooling, or any localhost URL.**
- Anything suggesting the build is not the submitted one.

---

## Afterwards

- Watch it once at speed. Confirm **the location dialog is visible in shot 11**, and that no
  "recorded without a location check" message appeared.
- Attach it to the App Review reply in App Store Connect.
Production check-ins require location verification.
  has already been run against it, and the reviewer does not need it.
- `Test Pitch` can be retired after approval with
  `update venues set is_active = false where name = 'Test Pitch'`. Harmless if left.
