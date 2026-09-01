# The App Review screen recording — directions

For Apple's Guideline 2.1 item 1. The written answers to items 2–7 are in
[`APP_REVIEW_2_1_REPLY.md`](APP_REVIEW_2_1_REPLY.md).

> **Rewritten 2026-09-01, on the owner's challenge, and the plan changed.** The previous version
> had you create a real match 25 minutes out, add players to it, generate a lineup, and film your
> live account — which meant either an empty match that demonstrates nothing, or real people's data
> on a video sent to Apple. The owner's objection was the right one: *"what prevents me from just
> using demo mode for everything and then proving the account sign-in works… I put all the plumbing
> in place for this."*
>
> **Nothing prevents it.** Checked rather than assumed, and all four claims below are verified:
>
> - **The location prompt is client-side.** `check-in/[id].tsx` calls
>   `Location.requestForegroundPermissionsAsync()` *before* it touches the API, so the iOS dialog —
>   the single frame Apple actually asked about — is identical in the demo.
> - **The demo sits in the check-in window permanently.** Probed against the real clock, not a
>   fixed anchor: `friday-fill` reports `canCheckIn=true` with `rsvp=in`. The fixtures are anchored
>   to `new Date()`, so this is true whenever you press record.
> - **The demo implements moderation.** `createModerationReport`, `blockUser` and `unblockUser` are
>   all in the mock.
> - **Rating is reachable** — `last-ball` reports `canRate=true` (CV-143).
>
> So the demo covers every core feature *and* the location prompt. The only two things it cannot
> show are the two that require an account to exist: **sign-in and account deletion.** Both are
> solo — a throwaway Apple ID, no second person, no fake match, nothing to organise.

---

## What has to be on camera, and where each part comes from

Apple named four things. Three of them the demo does better than a live account would:

| Apple asked for | Filmed in | Why |
|---|---|---|
| Typical flow through core features | **Demo** | Populated squads, a real lineup, a match in every state |
| Prompts for sensitive data (location) | **Demo** | The iOS dialog is client-side and identical |
| User-generated content, reporting and blocking | **Demo** | Fictional people to block and report |
| Registration, login **and account deletion** | **Real account** | The demo has no account to create or destroy |
| Purchase / subscription flows | — | The app has none |

**A fresh real account is empty, and that is fine.** It shows sign-in works and gives you something
to delete. The demo is where the app is shown *doing* things, which is what the Notes already tell
the reviewer to do.

---

## 📱 Device prep

- **A physical iPhone.** Not a simulator, not the web preview — Apple rejects simulator captures
  for this.
- **A throwaway Apple ID**, or accept that your own app account is destroyed. The last shot deletes
  the **app** account for whichever Apple ID you sign in with. Signing back in afterwards gives a
  fresh empty account; your squads, matches and ratings do not come back.
- **Reset Location & Privacy first** — see below. Without it the most important shot is silently
  lost.
- **Do Not Disturb on.** A notification banner mid-take means starting over.
- **Portrait, rotation locked. Battery above 50%** or plugged in.
- **Start from the home screen with the app closed.** Apple asked for capture starting at the icon.

### Reset the location permission, or shot 5 is worthless

If this phone has ever granted Calvin Ballers location access, **the dialog will not appear again**
and the shot Apple actually asked for shows nothing.

Settings → General → Transfer or Reset iPhone → Reset → **Reset Location & Privacy**.

Do it before the take, then do not open the app until you are recording.

---

## 🎬 The take

One continuous recording. Do not cut between shots — a stitched video reads as edited-around.
Pause about a second on each screen before acting; a fast tap reads as a skipped step.

| # | Shot | Watch for |
|---|---|---|
| 1 | Launch from the home icon | Let the splash and entry screen fully appear |
| 2 | **Browse as guest** | The `DEMO · FICTIONAL DATA` chip is visible — it is your honesty on camera |
| 3 | Home → open **the match kicking off in ~15 minutes** | **Not the big hero card.** See the note below — the hero is 5 days out |
| 4 | Lineup → drag one player | Drag sideways within a line; the insertion preview shows where it lands |
| 5 | **Check in** | **Let the iOS location dialog appear, then Allow.** The most important frame |
| 6 | Open a player → **Block** | One of the two moderation mechanisms Apple named |
| 7 | **Report** a squad or player, and submit it | The other one. Actually submit — an opened form is not a mechanism |
| 8 | Rate a completed match | Open the recent completed match and give a rating |
| 9 | **EXIT** on the demo chip → entry screen | Shows the demo is a mode, not the whole app |
| 10 | **Sign in with Apple** | The whole one-tap flow including the system sheet. Registration and login |
| 11 | **Delete the account** — four screens, below | **Last.** It ends the session |

### Shot 3: the match you want is not the one the app shows first

The demo carries five matches. The one you can check into is **`friday-fill`, which kicks off about
12 minutes after you open the app** — the fixtures are anchored to the real clock so this is always
true. **But it is not the hero card.** `orderMatches` sorts by status before kickoff, and `locked`
outranks `filling` — so the prominent card is `match-on`, **125 hours out**, while the match
starting in twelve minutes sits below it under the upcoming list.

Scroll past the hero and open the one whose kickoff is minutes away. It is the only one with a
live Check in.

### Shot 5: the app will say the location was not checked. Film it anyway.

After you allow the permission, the check-in succeeds and the app says **"Recorded without a
location check — nobody confirmed you were at the venue."** That is correct and you should let it
sit on camera rather than scrubbing past it.

**It does not mean the permission went unused**, which is the reading to head off. The app
requests, reads and **transmits** your real position on every check-in including this one —
`measured.input` carries the latitude, longitude and accuracy. What the demo skips is only the
*comparison* against a venue that does not exist at coordinates nobody is standing on. The app
saying so out loud is the honest behaviour, not a gap in it.

The reply spells this out for the reviewer, so the video and the written answer agree.

**Worth fixing after approval, not now:** the wording overstates. *"Recorded without a location
check"* describes an unverified distance, not an unread location, and a phrase like "distance not
verified" would carry that better. It is a copy change in a shipped binary, which is not a trade
worth making before review.

**Shots 6 and 7 are both required.** Apple named user-generated content *and* its moderation
mechanisms; showing Block without submitting a Report answers half.

### Shot 11 in full, because "delete account" is four screens and stopping early does not count

1. **Profile** → **Account** → scroll to the bottom → **Delete my account**.
2. The confirmation screen appears, headed *"Delete your account"*. **Tap the acknowledgement row**
   — *"I understand this cannot be undone."* **It is a checkbox, and the red button does nothing
   until it is ticked.** This is the step most likely to make the app look broken on camera.
3. Tap the red **Delete my account**.
4. Wait for the **"That is done"** screen. On a fresh account it reads *"Nothing you were hosting
   needed handing over."* **This screen is the proof** — stopping at the confirmation shows an
   intent to delete, not a deletion.
5. Tap **Done**. You land back on the entry screen, signed out.

**What is destroyed is the Calvin Ballers account, not the Apple ID.** The Apple ID signs in again
fine — it just creates a new, empty account.

---

## 🚫 Do not film

- **Other people's real data.** This is the whole reason the take runs in the demo: the fictional
  world is safe, your live squad is not.
- **The dev menu, Expo tooling, or any localhost URL.**
- Anything suggesting the build is not the submitted one.

---

## Afterwards

- Watch it once at speed. Specifically confirm **the location dialog is visible in shot 5** — that
  is the frame the whole reply rests on.
- Attach it to the App Review reply in App Store Connect.

---

## Still true, and not solved by the recording

Production check-ins require location verification.
its own bypass (CV-143) so the *recording* no longer depends on the server flag — but the submitted
Notes tell App Review that check-in works from anywhere, and a reviewer who signs in with their own
Apple ID and taps Check in will be refused with the flag off, after granting the permission Apple
wanted to see. Server-side setting, no build required.
