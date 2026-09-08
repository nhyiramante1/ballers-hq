# Device pass

**A checklist to work through on a real iPhone, in order.** Gate 4 of
`APP_STORE_RELEASE_CHECKLIST.md` is the authority on *what the release requires*; this is the
running sheet for *doing it*, with the things that shipped on 2026-08-24 called out because **no
device has ever run them.**

Tick as you go. Anything that fails, write down what you actually saw — not "broken".

---

## Before you leave the desk

- [ ] `git log -1` — record the commit you built from: `________________`
- [ ] Worktree clean (`git status`)
- [ ] EAS metadata reports that same commit
- [ ] **Redeploy the web app first.** CV-113 and CV-114 are server-side and reach the phone
      without a new binary; testing session persistence against an un-redeployed backend proves
      nothing
- [ ] Install fresh through TestFlight

---

## 0a · Build 16 — the delta since build 15. **This is the section that gates the recording.**

**Build 15's blocking surface was replaced wholesale, so none of it carries over.** What build 15
did verify is signed off and not repeated here:

- ✅ **Hero ordering (CV-158)** — owner confirmed on device 2026-09-07.
- ✅ **Avatars (CV-159)** — no blanks on device. The original report is closed as *unreproduced*,
  with the browser-only hypothesis standing.

### Blocking — the whole reason build 16 exists. Do this first, on the demo

- [ ] Demo → a player's profile → **Block**, confirm the alert
- [ ] **The button becomes Unblock and Report disappears** — no second Block, no way to report
      somebody you have already cut off
- [ ] The alert's wording matches what actually happens: *"They will not see you in player search or
      squad lists, and neither of you can invite the other to a squad. They stay visible to you, so
      you can unblock them later."* **It must not promise that notifications stop** — nothing gates
      notifications on blocks, and saying so would be the false claim build 16 removed
- [ ] Back out to **Find players** → they are **still listed, by name, with a blocked badge**
- [x] **The badge appears without leaving and re-entering the screen.** ✅ **Confirmed on device
      2026-09-07** against the development build at `cfdcc27`. It was broken before CV-169 and the
      fix is real — but note *how* it was confirmed: the first three attempts tested build 15's JS
      because a development build carries **no embedded bundle** and the phone was still running the
      TestFlight app. **If a fix appears not to work, prove which bundle is running before
      re-diagnosing it** — change a visible string and look for it.
- [ ] Search for them by name → found, badged
- [ ] Open a **squad** you share → they appear in the member list, badged, and **the header count
      matches the number of rows.** No more eight-versus-seven
- [ ] Open a **match roster** you share → their **real name**, badged. Not "Blocked player"
- [ ] **Account → Blocked players** → they are listed with **Unblock** on the row
- [ ] Unblock from there → the row goes, and the badge is gone from lists
- [ ] Airplane mode, open a profile → **neither Block nor Report**, and a line saying the state could
      not be read. *In the demo this cannot fire — the mock answers locally, so a known state is
      correct there. Test it on a real account*
- [ ] Airplane mode, **Account → Blocked players** → an error, and **not** "You have not blocked
      anyone"

### Gestures — CV-170. **Only a development build can check this**

- [ ] Open a **match with a lineup** → the formation card renders. *Before CV-170 this red-boxed in
      development and, worse, silently ran unregistered gestures in production*
- [ ] Drag a marker on the **lineup** screen → it still works, so the added root did not break the
      screen that already had one

### Lineups — CV-167 and CV-168

- [ ] A **three-a-side** (fwd, mid, def) → **the defender goes in goal, not the striker**
- [ ] Hand-move a player → the arrangement **stays put**; it is not re-balanced under you
- [ ] A match with an **odd number** confirmed → each side's header shows **its average rating**
      beside the count, so you can see the split rather than compute it
- [ ] Even sides → no uneven-sides notice

### Ratings — CV-160, CV-161, CV-162

- [ ] A revealed match shows **7.8 / 10**, never `/ 5`
- [ ] Tap 5 stars on the Rate screen → **10.0**
- [ ] The match screen shows a **count** — *"3 teammates rated you"* — not a list of names
- [ ] **See who rated you** opens its own screen, names only, **no score beside any name**
- [ ] **A notification when ratings reveal.** *Cannot be checked from the repo at all — it needs a
      real APNs round trip and a match that actually reveals. This is its only test*

---

## 0b · Build 15 — superseded by build 16

**Its blocking section is gone**, replaced above. Hero ordering and avatars are signed off.
Nothing here needs running.

---

## 0c · Build 14 — landed after build 13, only ever partly exercised

**Build 13 is commit `30403e7`. Everything below landed after it**, across 11 binary-affecting
commits. Build 14 did reach TestFlight, but **no documented pass was ever run against it** — it was
installed, poked at, and produced the blocking report that build 15 exists to fix. So treat this
section as unverified rather than done: build 15 contains all of it. Section 0 below covers what
build 13 already carries; this is the delta.

### The typed rating — the biggest new surface

- [ ] Open a completed match you checked in to → **Rate**
- [ ] Each teammate shows **their current rating** ("Now 82") beside the name
- [ ] The **stars still work** and are still the fast path
- [ ] The typed box takes **8.7** and keeps it — not 8.6, not 8.8. *This is the whole reason the
      database column was widened; if it drifts, say so immediately*
- [ ] Leave and return → the typed value is still shown
- [ ] Typing **1.5** is refused with a message naming 2.0, not silently accepted
- [ ] Tapping 5 stars and typing 10.0 produce the **same** result

### The rating prompt

- [ ] Home → an unrated recent match shows a green **"Rate your teammates"** panel
- [ ] Rating everyone in that match → the panel **stops appearing**
- [ ] It never claims the rating changes a number

### Squads

- [ ] Squad tab shows **Invite** as the first, primary action; it opens the invite panel directly
- [ ] Squad name reads **bolder** than before, same size
- [ ] **Report this squad is amber**, not green
- [ ] Leave a squad → **Leave is amber**, tapping once turns it **red**, and a **Cancel** appears
- [ ] Manage opens straight to the roster — **no "Choose a squad first" flash**
- [ ] Search a squad you are not in → the **member count is real**, never 0
- [ ] Orientation (a fresh account) offers **popular public squads** to join before Create

### Matches and the lineup

- [ ] Home and Squad rows **name the squad**, so two matches on one pitch are distinguishable
- [ ] The big formation card carries the **squad name** above the venue
- [ ] A match that has kicked off can **still be shared**
- [ ] Host an unfilled `auto` match → you can **start a provisional lineup** before it locks
- [ ] It shows an amber **Provisional** label, and the pitch renders rather than "Lineup not ready"
- [ ] Another player confirms → the provisional lineup **re-balances**
- [ ] Edit it by hand → it **stops** re-balancing
- [ ] When the match locks, confirmed players get **"Your lineup is final"**

### Ratings display

- [ ] A rating of 82.6 displays as **82**, not 83 — it holds until the next whole number is crossed
- [ ] Long name in Manage (e.g. "Jeremy Vince Antwi-Dadzie") → the **manager icon stays inside its
      column** and does not sit on REMOVE MANAGER

---

## 0 · Landed 2026-08-25, after the build you last tested

**Do the first row before anything else.** If it fails, the rest of the pass is unreachable.

### Sign-in — this was completely broken on the last build

- [ ] Entry → **Sign in to Calvin Ballers** → the sign-in screen **stays up**. It must not flash
      and bounce back to "How do you want to enter?"
- [ ] Complete a Google sign-in and land in the app
- [ ] Complete an **Apple** sign-in on a second account and land in the app
- [ ] "Back to entry choices" on the sign-in screen still works — that button was deliberately
      left alone and should behave exactly as before
- [ ] Sign out, then sign in again — twice in a row, since the failure was a race

> The cause was a 401 during sign-in being read as "your session expired", which reset the
> experience mode and bounced the screen. Every background call on that screen 401s by
> definition, so it could never succeed. **Watch for a repeat of the eleven-stale-sessions
> pattern in the database** — if signing in now stops creating unused session rows, that
> confirms the fix at the source.

### The walkthrough

- [ ] **Skip is clear of the status bar and the Dynamic Island** — it sat underneath them
- [ ] Skip still works from card 1

### The jersey

- [ ] The shirt no longer fills most of the screen — the crest below should be visible without
      a long scroll
- [ ] The **number** sits high on the shirt, not low, and reads close to a real jersey's
      proportions
- [ ] The **name** across the shoulders is legible and does not collide with the number
- [ ] A **two-digit** number (10–99) still fits inside the printed panel with room each side
- [ ] Check both a short name and a long one — long names shrink to fit rather than clipping

### The lineup editor

- [ ] Formation tab with **nothing selected**: no dividing lines and no GK/DEF/MID/ATT labels —
      just the pitch markings
- [ ] Tap a player → the bands and labels appear, and a **Cancel** control shows above the pitch
- [ ] **Cancel exits.** Tapping the pitch away from a band or a player also exits
- [ ] The **GK band is no longer taller than the attack** — ATT/MID/DEF have real room
- [ ] Drag still works on both the pitch and the team lists
- [ ] Team lists read as one outline with filled cards inside, not three nested boxes

### The founding badge — it will be absent until you do this

`FOUNDING_MEMBER_CUTOFF` is set and correct. The badge still needs a **completed check-in**,
which is the rule from CV-111 — the timestamp that unlocks it is written by check-in and by
nothing else.

- [ ] Create a match kicking off **within the next 30 minutes** and RSVP in
Production check-ins require location verification.
- [ ] The reveal popup fires **once**
- [ ] The badge then appears on your crest, and on your row in Manage and Members
- [ ] Check in to a **second** match → the popup does **not** fire again

---

## 1 · Never run on a device before — do these first

Everything here was written on 2026-08-24 and has only ever been seen in a browser.

### The player card

- [ ] Profile shows the **jersey** as the first thing on screen
- [ ] Your **nickname** is across the shoulders, the **number** below it, your **real name** in
      script beneath — script face, not slanted system text
- [ ] The name and number sit **on** the fabric, not floating above it. This is the one thing a
      browser cannot honestly show
- [ ] Clear your nickname in Account → the shirt shows your account name and **no signature**
- [ ] Clear your number → a muted italic line, not a shouted label
- [ ] Clear **both** → **one** combined prompt, never two stacked
- [ ] The crest below does **not** repeat your name or number

### Dark and light

- [ ] Dark: the case **dissolves** into the page, no visible rectangle edge
- [ ] Light: the case is a **framed card** with a border — deliberate, not broken
- [ ] Switch themes in Account and check both again

### The founding badge

- [ ] Before any check-in: **no badge anywhere**. This is the rule, not a bug
- [ ] Complete a check-in → the **reveal** appears once, and points you at your profile
- [ ] Profile now shows the gold **OG** mark on the avatar corner
- [ ] Check in to a **second** match → the reveal does **not** fire again
- [ ] The badge shows on **other people's** roster rows too, not just yours

> **Claude New is replacing the badge artwork with a gold-coin asset.** If that lands before your
> build, the mark will look different from anything described here — the behaviour above is what
> matters.

### The walkthrough

- [ ] Appears **after setup**, on a real account (the demo path cannot reach it)
- [ ] Five cards, each showing a **real app screen**, not a paragraph
- [ ] **Skip works on card 1** — the tour must never trap
- [ ] Back appears from card 2, "Next" becomes "Done" on the last card
- [ ] Finishing lands you in the app; it does not re-appear on the next launch
- [ ] Account → replay control re-opens it and returns you to Account, not Home

### Buttons and tone

- [ ] Entry screen: **"Browse the demo app" looks like a button**, not text
- [ ] RSVP **out** on a match → **"I'm in" is green**, not the same grey as everything else
- [ ] A match **you host** → I'm out → **"Never mind, I'm staying in" is above the successor list**,
      green, and shaped as a pill rather than another full-width tile
- [ ] Cancel a match → the copy reads *"Calling this off tells everyone the match is not
      happening. It cannot be undone."*
- [ ] Share buttons carry the **share glyph** and are the **same height** as before
- [ ] Managers show a badge in the squad roster; owners read **OWNER**

### Ratings

- [ ] Rate a player, leave the screen, come back → **the rating is still shown**
- [ ] The **±0.1** stepper appears once a rating exists, and reaches a value like **4.3**
- [ ] A whole tap reads "4", not "4.0"

### Privacy

- [ ] Account → set your profile **private**
- [ ] A non-squadmate cannot open your card; a squadmate still can
- [ ] Open a match link **signed out** — a private player shows **first name only, no Snapchat**
- [ ] Squad → Manage → set the squad **private** (owner/manager only)
- [ ] The squad no longer appears in search; existing members are unaffected
- [ ] Members are **notified** the squad's visibility changed

### Copy

- [ ] Nothing says "ball" where it should say "match" — Home, Squad, create, cancel
- [ ] Home with no upcoming match reads **"No matches upcoming"**

---

## 2 · Session persistence — the reason CV-113/CV-114 exist

**This one needs patience rather than taps.** The bug was that a slow session lookup was read as
"signed out", so the failure only appears when the server is cold.

- [ ] Sign in
- [ ] Force-quit the app, reopen → still signed in
- [ ] **Leave it 24–48 hours without opening it**, then open → **still signed in**
- [ ] Airplane mode, open the app → it must **not** dump you to the sign-in screen

> If you get logged out again, say how long it had been and whether you were on wifi or cellular.
> That distinguishes a cold-start timeout from a genuine expiry.

---

## 3 · The geofence — the proof Gate 6 needs

Full protocol is in `APP_STORE_RELEASE_CHECKLIST.md`. The short version:

Production check-ins require location verification.
- [ ] Create a match at the venue, timed so you arrive **inside the check-in window** — it opens
      30 minutes before kickoff and closes at kickoff + duration
- [ ] **Inside the radius:** check-in succeeds **and** the "recorded without a location check"
      notice is **absent** — its absence is how you know the flag took effect
- [ ] **Well outside — 300 m+, not 130 m:** *"You are too far from this venue"* ← **this is the
      whole gate.** A boundary test proves nothing against a 120 m radius
- [ ] **Indoors / under cover:** *"not precise enough yet"* — correct, not a bug; accuracy is
      checked before distance
- [ ] **Permission denied:** the refusal plus a working Settings escape
- [ ] Record which venue, which radius, and the exact wording of the refusal

**You can do this from anywhere** — `Owner Test Pitch (NJ)` is seeded at 39.975528, −74.832722 with
a 120 m radius. Deactivate it when done:
```sql
update venues set is_active = false where name = 'Owner Test Pitch (NJ)';
```

---

## 4 · The freeze — the one open Gate 1 row

**This is the only known thing that could block the release.** The fix is a mitigation and has
never been proven on a device.

- [ ] Sit on a **locked** match-detail screen
- [ ] Have someone submit a **guest request** so the notification arrives while you are on it
- [ ] Does the screen freeze? Can you still scroll, tap, navigate back?
- [ ] Repeat with the app **backgrounded** and reopened on the notification

---

## 5 · Everything the release checklist already requires

Gate 4's own list, unchanged — work it from the checklist rather than duplicating it here:
auth round trips for both providers, profile edits, squad create/search/join/leave/manage, the full
match lifecycle, deep links from Safari and embedded browsers, notification permission and
foreground/background delivery, truthful T−2h and T−20m reminders, account deletion and the
deleted session being refused, offline start, slow API, repeated taps, resume.

- [ ] **VoiceOver** — the jersey announces the player and number; badges announce "Founding
      member" and "Squad manager" rather than reading as decoration
- [ ] **Dynamic Type** at large sizes — the jersey number and the rating are the biggest text the
      app draws and are the first things to clip
- [ ] Touch targets: the inline squad-management controls were below the minimum until today

---

## Before you call it passed

- [ ] Every crash, freeze, blocked core action or misleading terminal state is resolved
- [ ] Anything deferred is written down with a reason, not carried in your head
- [ ] The freeze row is either ticked or **explicitly** still open
