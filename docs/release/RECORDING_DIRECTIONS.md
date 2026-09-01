# The App Review screen recording — directions

For Apple's Guideline 2.1 item 1. The reply itself is in
[`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md); that file's shot list is the *what*, this
file is the *how*, and the prep below is the part that will actually cost you a take.

**Read the pre-flight before you pick up the phone.** Two of the nine shots are impossible unless
you set something up in advance, and you cannot discover that halfway through a continuous
recording.

> **Updated 2026-09-01 for build 14.** Written on 2026-08-28 against build 13, and three of its
> statements had gone stale — it told you not to upload a new build, warned about a sign-out bug
> that is now fixed, and said the demo cannot check in, which CV-143 changed. All three are
> corrected below and the old text is struck rather than deleted, because acting on the old
> version changes what you film. The delete step is also written out properly: it is four screens,
> and the acknowledgement checkbox is the thing that will make the app look broken on camera.

---

## ⏱ Pre-flight — the timing trap

**Check-in opens 30 minutes before kickoff and closes at kickoff + match duration.**
(`checkInOpens = kickoff − 30 min`, `checkInCloses = kickoff + durationMin`.) Outside that window
the button is not merely disabled — `canCheckIn` is false and there is nothing to tap.

**Shot 6 is the single most important frame in the recording**, because it is where the iOS
location permission dialog appears and that is the bullet Apple actually asked about. So:

1. **Before recording, create a real match with a kickoff about 25 minutes out.** That puts you
   inside the window for the whole take with margin on both sides.
2. **RSVP yourself in** — check-in also requires a confirmed RSVP.
3. **Get bodies on the roster** so shot 5 has a formation worth showing. As host you can add
   players and guests directly; a lineup with two people does not demonstrate anything. Six or
   more looks like a real team sheet.
4. **Generate the lineup** before recording, or be ready to do it on camera — either is fine, but
   know which you are doing.

Production check-ins require location verification.
kitchen, tap Check in, grant the location permission on camera, and get *"Too far from the venue"*
— on video, in the exact shot meant to prove the feature works, contradicting the Notes already
submitted.

### Reset the location permission first

If you have ever granted this app location access on this phone, **the dialog will not appear
again** and shot 6 silently loses its entire point.

Settings → General → Transfer or Reset iPhone → Reset → **Reset Location & Privacy**.

Do this before the take. Then do not open the app until you are recording.

---

## 📱 Device prep

- **A physical iPhone.** Not a simulator, not the web preview. Apple will reject a simulator
  capture for this.
- **A throwaway Apple ID**, or accept that your own app account is destroyed. Shot 9 deletes the
  **app** account for whichever Apple ID you sign in with at shot 2. Signing back in afterwards
  gives you a fresh empty account — your squads, matches and ratings do not come back.
- **Do Not Disturb / Focus on.** A notification banner mid-take means starting over.
- **Portrait, locked.** Do not let it rotate.
- **Battery above 50%**, or plugged in.
- **Start from the home screen**, app closed. Apple asked for capture starting at the icon.

---

## 🎬 The take

One continuous recording. Do not cut between shots — a stitched video reads as edited-around.

Move deliberately and **pause about a second on each screen** before acting. Reviewers watch at
normal speed and a fast tap reads as a skipped step.

| # | Shot | Watch for |
|---|---|---|
| 1 | Launch from the home icon | Let the splash and entry screen fully appear |
| 2 | Sign in with Apple | The whole one-tap flow, including the system sheet |
| 3 | Home → open the next match | This is the match you created in pre-flight |
| 4 | RSVP "I'm in" | Pause so the confirmed count visibly moves |
| 5 | Lineup → drag one player | Show the formation, then one drag that lands |
| 6 | **Check in** | **Let the location dialog appear on camera, then Allow.** Do not pre-authorise |
| 7 | Block a player, then submit a report | Both moderation mechanisms Apple named, actually submitted |
| 8 | Back to entry → Browse as guest | Proves the no-account route exists |
| 9 | Delete the account — **four taps, see below** | **Last.** It ends the session |

**Shot 7 needs both halves.** Apple named user-generated content and moderation specifically;
showing Block without submitting a Report only answers half the question.

### Shot 9 in full, because "delete account" is four screens and stopping early does not count

Reviewers check that deletion actually completes. The flow, exactly as the app presents it:

1. **Profile** tab → **Account** → scroll to the bottom → **Delete my account**.
2. The confirmation screen appears, headed *"Delete your account"*. **Tap the acknowledgement**
   — the row reading *"I understand this cannot be undone."* It is a checkbox, not a label, and
   **the delete button does nothing until it is ticked.** This is the step most likely to make you
   think the app is broken on camera.
3. Tap the red **Delete my account**.
4. Wait for the **"That is done"** screen — it lists what happened to any matches you were
   hosting. **This screen is the proof.** Stopping before it shows an intent to delete, not a
   deletion.
5. Tap **Done**. You land back on the entry screen, signed out.

**What is being deleted is the Calvin Ballers account, not the Apple ID.** The Apple ID is
untouched and can sign in again — which creates a *new*, empty account, not the old one back.

**There is nothing to record for purchases** — the app has no paid content.

---

## 🚫 Do not film

- **Other people's real data.** The demo world is fictional and safe; the real account is not. If
  your real squad has people in it, prefer a squad you populated yourself.
- **The dev menu, Expo tooling, or any localhost URL.**
- Anything suggesting the build is not the submitted one.

---

## Afterwards

- Watch it once, at speed, before uploading. Specifically confirm **the location dialog is visible
  in shot 6** — that is the frame the whole reply rests on.
- Attach it to the reply in App Store Connect.
- The written answers to items 2–7 are in
  [`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md), and **its blanks are filled** — item 2's
  device list and the social-provider question were both answered on 2026-08-28.

**This section used to say "do not upload a new build — that restarts the review queue."** That was
right on 2026-08-28, when the plan was to answer 2.1 against build 13. **The owner reversed it**:
build 14 exists and is the binary going for review, so the recording is made *on build 14* and the
reply accompanies the new submission. Recording against 13 would now mean filming a build nobody
is reviewing.

---

## Both of this file's original warnings have since been fixed — 2026-09-01

Kept rather than deleted, because the recording changes if you act on the old text.

**~~Build 13 predates the keychain sign-out fix~~ — fixed and shipping in build 14.** The stored
session cookie is now written with `AFTER_FIRST_UNLOCK`, and a 401 on a request that carried no
credential no longer signs anybody out. A reviewer whose phone locks mid-review keeps their
session. Nothing to work around.

**~~The demo world geofences check-in independently of the server flag~~ — fixed by CV-143.**
`createReviewFixtureState` now sets its own `checkInGeofenceBypass`, so **check-in succeeds in the
demo from anywhere**, and the app still says on screen that the location check was skipped. The
old instruction to record shot 6 *"on the real signed-in account, not in the demo"* is no longer
forced by this.

**Record shot 6 on the real account anyway**, for a different reason: Apple asked to see the
permission prompt, and shots 2 and 9 are already real-account flows, so switching worlds mid-take
to reach check-in would make one continuous recording read as two. The demo bypass is what protects
the *reviewer*, not the recording — and it means you no longer have to explain the guest world's
limits in the reply.
