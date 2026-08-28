# The App Review screen recording — directions

For Apple's Guideline 2.1 item 1. The reply itself is in
[`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md); that file's shot list is the *what*, this
file is the *how*, and the prep below is the part that will actually cost you a take.

**Read the pre-flight before you pick up the phone.** Two of the nine shots are impossible unless
you set something up in advance, and you cannot discover that halfway through a continuous
recording.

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
- **A throwaway Apple ID** — shot 9 deletes the account and ends the session. Do not use your own.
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
| 9 | Profile → Account → Delete account | **Last.** It ends the session |

**Shot 7 needs both halves.** Apple named user-generated content and moderation specifically;
showing Block without submitting a Report only answers half the question.

**Shot 9 genuinely completes the deletion.** Reviewers check for this, and a flow that stops at
the confirmation screen does not count.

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
- Upload to App Store Connect against the existing submission. **Do not upload a new build** —
  that restarts the review queue and spends an EAS slot.
- The written answers to items 2–7 are in
  [`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md); two blanks in it are yours to fill (your
  exact iPhone model and iOS version, and which social providers are actually configured in
  Vercel).

---

## Known, and not fixed by this recording

**Build 13 predates the keychain sign-out fix**, so a reviewer whose phone locks mid-review can be
signed out. Fixed on `main`, ships next build. Shipping now would restart the queue, so it is a
recorded risk rather than an action.

Production check-ins require location verification.
is a server setting; the mock does its own distance check on-device and does not know the flag
exists. A reviewer who explores via *Browse as guest* cannot check in from anywhere but
Grandville, Michigan. Record shot 6 on the **real signed-in account**, not in the demo.
