Status: accepted — all four decisions taken 2026-09-22. Built while build 19 is in review; it ships as build 20.

# The organiser role — design

The owner's idea, 2026-09-16, and the scoping in [`MATCHDAY_BRIEF.md`](MATCHDAY_BRIEF.md) §4: a person
who belongs to **neither** squad arranges a match between two squads, both squads accept, and **only
the organiser records the result**. Tournaments later stand on this.

This is a design, not an implementation. It names what the code assumes today, what has to change,
and the four questions only the owner can answer.

---

## What the product assumes today

**Authority has two seats, and both are inside a squad.** `loadSquadMatchAuthority` computes
everything from the **host** — the person who called the match — and **owner/manager membership of
the squads on it**. `canManageMatch` is `controlsHome || (accepted && controlsAway)`. There is no
seat for someone with authority over a match and no membership on either side.

**A squad match is asymmetric by construction.** The **home** squad is whoever created the match; the
**away** squad is invited and answers. The schema records only that answer — `away_squad_accepted_at`
and `away_squad_declined_at`, with a check that both are never set — and the per-side settings
constraint ties `away_min_players` to the away acceptance. Nothing anywhere records a *home* answer,
because the home side never had a question to answer.

**The host is a player.** Creating a match inserts the creator into `match_players` with
`rsvp: "in"`, `isVerified: true`. Host succession (`passHost`) picks from confirmed players, and
check-in requires the actor's own confirmed row. An organiser is not playing.

**Result reporting is two-sided.** `canReportResult` requires `controlsHome`; `canDisputeResult`
requires `controlsAway`. The row keeps the outcome, the scores, the challenge window and a dispute
timestamp — but **not who reported it**, because until now that was always the home side.

---

## The shape proposed

### 1 · The seat

A nullable **`organizer_user_id`** on `matches`. When it is set, that person holds the organiser seat
and — this is the load-bearing part — **`controlsHome` must not be inferred from having created the
match**. Authority becomes three named sources rather than two: the host, side membership, and the
organiser.

*Rejected for now: a `match_officials` table.* It is the right shape once there are referees and
scorers, and tournaments may bring them. But a table today buys generality this feature does not use
and makes every authority read a join. The column is one migration now and one migration later if
the table arrives; the loss is bounded and visible.

### 2 · Both squads answer

Add **`home_squad_accepted_at`** and **`home_squad_declined_at`**, mirroring the away pair, with the
same "never both" check. An organiser-created match starts with **neither** side accepted. The
existing settings constraint that binds `away_min_players` to away acceptance gains a home twin.

**Status:** an organiser-created match is **`draft`** until both squads accept and becomes `filling`
on the second acceptance. `draft` already means "not yet open to RSVPs" and check-in already refuses
it, so this reuses a state rather than inventing one. A decline by either side ends the match the way
an away decline does today.

### 3 · Who may do what

| | Organiser | Home owner/manager | Away owner/manager |
|---|---|---|---|
| Set venue, kickoff, duration, title | ✅ | ❌ once an organiser holds the match | ❌ |
| Cancel the match | ✅ | ❌ | ❌ |
| Accept / decline for their squad | ❌ | ✅ | ✅ |
| Roster and RSVPs | ❌ | ✅ own side | ✅ own side |
| Lineup | ❌ | ✅ own side | ✅ own side |
| Report the result | ✅ **only** | ❌ | ❌ |
| Dispute the result | ❌ | ✅ | ✅ |

**The organiser never touches a lineup or a roster.** That is the whole point of the role: they
arrange and adjudicate, the squads play. It also keeps the side-owned lineup work intact — no new
writer, no new conflict case.

**Add `result_reported_by`** (user id). Dispute rights then follow from *who reported* rather than
from which side you are on, which is what makes "both squads may dispute" expressible at all. Without
it the existing `controlsAway` rule silently keeps the home squad from ever challenging an
organiser's scoreline.

### 4 · The organiser is not a player

Creation by an organiser must **not** insert the creator into `match_players`. Everything that today
assumes the host is playing has to be read again with that in mind — `passHost`, check-in, the
at-risk and lock rules, no-show adjudication. **This is the largest correctness risk in the feature**
and the reason the design says it out loud rather than leaving it to implementation.

`host_id` is `NOT NULL` and referenced throughout. Keep the organiser as `host_id` **and** set
`organizer_user_id`, so existing host paths keep a subject, and treat "host who is not on the roster"
as the new case to be tested — rather than making `host_id` nullable, which would touch far more.

### 4a · What the organiser sees — **decided 2026-09-22: the fixture officer's view**

Enough to run a fixture, nothing that reopens the privacy the squad-vs-squad work settled:

- **Readiness per side:** whether each squad has accepted, and its confirmed count against **its own**
  minimum. Numbers, not names — this is the question an organiser actually asks all week.
- **One contact per squad:** the owner or manager's display name, so there is somebody to chase. Not
  the roster, not contact details.
- **Check-in counts on the day**, per side. A team arriving with four players is a forfeit
  conversation, and a count is enough to have it.
- **Team sheets only where a squad shares them.** The organiser inherits each side's own sharing
  choice rather than overriding it. A competition that needs both sheets unconditionally is a later
  decision, and it should be an opt-in a squad makes when accepting — not a power the seat carries.
- **The result panel**, exclusively, and whether either squad has disputed.
- **The trail:** acceptances, the report, and changes. The match already records these events; the
  organiser is the one person with a reason to read them.

Explicitly not: individual RSVPs on a squad that has not shared, ratings, contact details, and any
lineup a squad kept private.

### 4b · Handing over an existing match — **decided 2026-09-22: allowed, and kept plain**

The owner: the flexibility is worth having, but the process must not become a thing to learn.

**One action, one acceptance, one way back.** A home owner or manager names a person as organiser;
that person accepts; from then on the organiser holds the fixture and the two squads hold their own
sides. The organiser may step down, which returns the match to the two-seat model it came from. No
transfer between organisers, no history of seats, no partial powers.

**What the handover does not change:** which squad is home, either side's roster, either lineup, or
anything already reported. If a result has been filed, the match is past the point where handing it
over means anything, so the action is offered only before the result exists.

### 5 · Abuse

Anyone could name two squads they have nothing to do with. The invitation is the defence: a match
neither squad accepted is nothing, and it expires with its own kickoff. Worth deciding whether an
organiser invitation is rate-limited per person per day. Blocking already prevents contact between
individuals; a squad that never accepts is never bothered again.

---

## 5a · When an organiser deletes their account (owner, 2026-09-23)

Account deletion already asks nothing and decides everything: hosted matches are transferred or
cancelled, and the "That is done" screen lists what happened. A neutral fixture cannot go through
that path — the ordinary player-host succession hands `host_id` to some confirmed home player while
`organizer_user_id` still points at the deleted account, splitting fixture authority from the person
who is supposed to report the result.

**The owner's rule:** *"they should be prompted to handle matches outstanding … if they decide to do
nothing then it goes back to the first squad to accept."*

So deletion gains a step, and only for someone who organises something:

- **They are shown their outstanding fixtures** before the account goes, and choose per fixture:
  hand it to somebody, or call it off. This is the one place the product asks a leaving user to
  decide rather than deciding for them, because two other squads' evening depends on it.
- **Doing nothing is a real answer, and it is safe:** each fixture returns to **the first squad that
  accepted it**, which becomes its home side under the ordinary two-seat model. That squad chose to
  be in this match and has a manager who can run it; the other squad keeps the fixture it accepted.
- **A fixture nobody has accepted is simply cancelled** — there is nobody to give it to.
- The ordinary player-host succession is never invoked for a neutral seat. A regression proves it.

This is the same shape as the handover in §4b: one action, one acceptance, and a way back to the
two-seat model the match came from.

## 5b · Forfeits — authorised 2026-09-23

A walkover is a result with a winner and no score, which the schema already allows: the outcome
column is the source of truth and scores are optional (the "Only know who won?" path). One nullable
column records **why** — which side failed to field a team, or both.

- **Who declares it.** The organiser where there is one; otherwise the home side reports as today,
  and the existing 72-hour challenge covers a self-serving claim. No second adjudication path.
- **It counts.** A win and a loss in records and head-to-head — a table that ignores walkovers
  rewards not turning up. **Both sides forfeiting** is a result with no winner, not a draw; a draw
  says a game happened.
- **It says nothing about individuals.** Attendance and no-show adjudication keep working from
  check-ins. Marking eleven people absent because their squad forfeited is an inference the app
  cannot support.
- **It is offered where it is obviously true.** Check-in counts per side already exist, so when a
  side is under its own minimum at kickoff the result screen leads with "X did not field a team"
  rather than making somebody invent 3–0.

## 6 · Pitch clashes — a nudge, not a gate (owner, 2026-09-23)

**The owner:** intramurals often run two or three matches at once, so a warning on every overlap
would be noise to the coordinator — *"just a nudge would be good instead of constantly disturbing
the organiser"* — while a casual organiser *"would definitely want to know there is some chance of a
clash"*.

**The rule that tells them apart without a setting: whose match you are clashing with.**

- **Your own other fixture** → a plain line of information. "You have two other fixtures here at
  6:00 PM." No colour, no friction. This is the coordinator's normal Tuesday.
- **Somebody else's match** → an amber nudge. "Another match is booked here then." This is the
  casual organiser about to double-book a field with a squad they have never met.

It degrades correctly both ways: the coordinator is still told when an outside squad appears on
their pitch, and the casual organiser is not nagged for deliberately running two of their own games
side by side.

**Two constraints.** It **never blocks the save** — the app does not own the booking, and the venue
record may legitimately cover a field that holds several games. And it is **never a dialog**: an
inline line beneath the pitch and time, on creating a match, arranging a fixture, and changing time
or pitch.

**What it may say about someone else's match** is a privacy question, answered the way the rest of
the product answers it: name the match only when the viewer could already see it — their own, or a
public one — and otherwise say that the pitch is taken, which is enough to make somebody pick
another slot.

**Cost:** an overlap query on venue and kickoff window, one additive index, and a line in three
screens. No new concept in the data.

---

## 7 · Two modes, one account — owner, 2026-09-23

The owner, after arguing the alternatives down: *"a switch that switches the mode … so that when you
are in coordinator mode you lose all the player UI … and so that there is no overlapping noise from
two modes that should not really interact … yes it will make organizer take longer to launch but at
least we get it right first time."*

**What was rejected, and why the record matters.** Separate accounts were seriously considered. The
argument that an organiser needs a player history did not survive its own main case — the paid
coordinator may never have played a match, so trust cannot come from a badge — and a squad's real
protection is that an invitation does nothing until they accept it, plus block and report. What
survives against separate accounts is ordinary friction: a second Apple or Google identity, which is
a wall the owner has already hit. A *job* account (`the intramural coordinator`, handed to next year's
student) remains the right answer for the role that outlives its holder, and nothing here prevents
one.

### The shape

- **Mode is stored on the account, not held in the client.** That is the whole point: the server
  knows which mode you are in, so it can filter what it sends you, not merely what you see.
- **It swaps the tab set.** Playing: Home, Squad, Profile. Organising: Fixtures, later Seasons, and
  Profile. Account and identity are shared — one person, one profile, one set of details.
- **It appears only once you hold a fixture or an invitation to organise.** Everybody else's app is
  exactly what it is today, which is what stops this becoming noise for the players who will never
  use it.
- **Each mode owns its notifications.** Not a global mute: the categories eligible in coordinator
  mode are the fixture ones, and the player ones are the match ones. The per-reason switches already
  designed for Account exist per mode.

### The two rules that stop it becoming a trap

1. **Nothing goes quiet without saying so, and nothing is lost.** Switching modes states what will
   stop reaching you. A suppressed notification is still waiting in the other mode when you return —
   suppressed means *not pushed*, never *discarded*. **"Matches I am playing in" reaches you in
   either mode by default**, and turning that off is a deliberate act, not a side effect of
   organising. A missed at-risk match is invisible until somebody's evening collapses, which is the
   one failure this feature could cause and never be blamed for.
2. **A notification from the other mode is a door.** Tapping a fixture chase while in playing mode
   switches mode and opens it, rather than refusing to show it.

### What it costs

An additive column for the stored mode, push routing that reads it, a second tab set, the per-mode
notification preferences, and the switch itself with its first-time explanation. It is the largest
piece of the organiser work and it delays the role — accepted by the owner deliberately, on the
grounds that the split is easier to build once than to retrofit.

**Build 19 sees none of it.** An unmarked client (no `X-Client-Build`) is always in playing mode as
far as the server is concerned, so nothing it expects is ever filtered away.

---

## Migration sketch

One migration, generated by the merge seat, all additive:

- `matches.organizer_user_id uuid references users(id)`
- `matches.home_squad_accepted_at timestamptz`, `matches.home_squad_declined_at timestamptz`
- `matches.result_reported_by uuid references users(id)`
- checks: home accept/decline never both; `organizer_user_id` distinct from both squads' membership is
  **not** expressible in SQL and belongs in the service.

Every existing row keeps working: `organizer_user_id` null means the two-seat model unchanged.

---

## Slices, once the design is accepted

1. **Seat and acceptance.** Column, both-sides acceptance, `draft` until both answer, authority
   rewrite in `loadSquadMatchAuthority`, invitations to two squads. Server + mock parity.
2. **Result by the organiser.** `result_reported_by`, reporting restricted to the organiser, both
   squads able to dispute, the existing windows unchanged.
3. **Screens.** Creating a match as an organiser, the two invitation cards, the organiser's own
   result panel, and what a player sees on a match nobody they know arranged.

The host-is-not-a-player risk is exercised in slice 1, not deferred to slice 3.

---

## Questions for the owner

1. ~~May the organiser also play?~~ **Decided: no.** The organiser is not on either team sheet of a
   match they organise, cannot RSVP to it and cannot be added to it as a player or a guest. The
   person filing the result is never on the pitch — which is the whole reason the seat exists.
   *The account is not barred from football:* the same person plays in matches they do not organise,
   exactly as before. It is the match that excludes them, not the app.
2. ~~Can a squad hand its own match to an organiser?~~ **Decided: yes — see §4b.**
3. ~~What does the organiser see of each squad?~~ **Decided: the fixture officer's view — see §4a.**
4. ~~Does this need to be in v1?~~ **Decided: build 19 ships as soon as it is approved; the organiser
   role follows as build 20, an ordinary update.** Owner, 2026-09-22: *"I can always release 19 and
   then the app is out there in usage, then 20 can be in review in the meantime and be released as
   an update whenever ready."* The season is running now, so being live beats being complete.

   What this changes about how we work:

   - **Build 19 stops being a candidate and becomes the installed app.** From its release, every
     server change must keep working for people still on 19 until they update — the same discipline
     the build-18 compatibility work established, now with real users behind it. Codex New's bench
     finding is exactly this class of bug, and it will not be the last.
   - **The organiser migration is additive and harmless to 19**, which never reads those columns.
     Server first stays the order: migrate, deploy, then ship the binary that uses it.
   - **20 needs its own review**, but nothing waits on it. If it slips, the live app is unaffected.
   - **EAS Update is now a real tool**, since 19 carries it: a JavaScript-only fix reaches live users
     without a review. It is for fixes, not for shipping the matchday features around review.
