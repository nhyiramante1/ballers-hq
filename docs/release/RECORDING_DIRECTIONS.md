# The App Review screen recording — directions

For Apple's Guideline 2.1 item 1. The written answers to items 2–7 are in
[`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md).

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
| Typical flow through core features | **Demo** | Populated squads, a full lineup, matches in every state |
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

### 2. Test Pitch — already added, 2026-09-01

Inserted into production from the owner's plus code `fictional-campus-grid` → `fictional-campus-grid`:

```
Test Pitch · Grand Rapids · 0.0000000, 0.0000000 · radius 250m
```

Venues are plain rows, so this needed **no build**. It sits about 0.5 km from the existing Calvin
University venues, which is the corroboration that the decode is right.

**Test the check-in once before recording.** The server refuses when GPS accuracy is worse than the
venue radius, and indoor accuracy can be poor. If it refuses with *"not precise enough"*, stand
near a window or step outside — or say so and the radius can be raised.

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

### Pre-flight on the throwaway account, before you record

Sign in on the throwaway **Google** account, set up what shot 9 needs, then **sign out**:

1. Create a squad — any name; you will be its only member.
2. Call a match at **Test Pitch** with kickoff about **25 minutes out**. Check-in opens 30 minutes
   before kickoff and closes at kickoff plus the match duration, so this keeps you inside the
   window for the whole take with margin at both ends.
3. **RSVP yourself in** — check-in requires a confirmed RSVP.
4. Do one test check-in to prove the GPS accuracy passes indoors. **Then call a second match**, the
   same way: you cannot check in twice, and shot 9 needs an unused one.
5. Sign out.

---

## 🎬 The take

One continuous recording. Do not cut — a stitched video reads as edited-around. Pause about a
second on each screen before acting; a fast tap reads as a skipped step.

| # | Shot | Watch for |
|---|---|---|
| 1 | Launch from the home icon | Let the splash and entry screen fully appear |
| 2 | **Browse as guest** | The `DEMO · FICTIONAL DATA` chip is visible — your honesty, on camera |
| 3 | Open a match → show the formation | Crest, confirmed count, the pitch |
| 4 | Lineup → drag one player sideways | The insertion preview shows where it will land |
| 5 | Open a player → **Block**, then **Report** and submit it | Both mechanisms Apple named. An opened form is not a mechanism |
| 6 | Rate the completed match | It is in Recent, marked as played |
| 7 | **EXIT** on the demo chip → entry screen | Shows the demo is a mode, not the whole app |
| 8 | **Sign in with Google** | The whole flow. Both provider buttons are on screen first — let that frame land |
| 9 | Open your Test Pitch match → **Check in** | **Let the location dialog appear, then Allow.** It verifies — no caveat |
| 10 | **Delete the account** — five screens, below | **Last.** It ends the session |

**Shot 9 is the frame the whole reply rests on.** On playback, confirm the iOS dialog is actually
visible. **If you see "Recorded without a location check", the bypass is still on** — stop, turn it
off, redeploy, and re-record.

### Shot 3: the match shown first may not be the nearest one

`orderMatches` sorts by status before kickoff and `locked` outranks `filling`, so the hero card can
be a match days away while a nearer one sits below it. It does not matter which you open for shots
3 and 4 — any match with a generated lineup works. **Filed as a real bug for after approval:**
leading with a match five days out is wrong for an app whose question is "is there a ball on
tonight", but changing match ordering affects every user and deserves a brief, not a patch into a
binary about to be submitted.

### Shot 10 in full, because "delete account" is five screens and stopping early does not count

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

- Watch it once at speed. Confirm **the location dialog is visible in shot 9**, and that no
  "recorded without a location check" message appeared.
- Attach it to the App Review reply in App Store Connect.
Production check-ins require location verification.
  has already been run against it, and the reviewer does not need it.
- `Test Pitch` can be retired after approval with
  `update venues set is_active = false where name = 'Test Pitch'`. Harmless if left.
