# Build 13 device pass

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
