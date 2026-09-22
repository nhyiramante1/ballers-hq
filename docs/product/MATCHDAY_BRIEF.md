# Matchday brief — guests on the pitch, a bench, live formation, and an organiser role

Owner, 2026-09-22, while build 19 waits for review. This work lands on `feature/matchday` and ships
with the manual v1 release after approval. Nothing here goes to `main` before the owner says so.

Four pieces, smallest first. The first three are one story — **what the manager is holding during a
match** — and the fourth is a different question about who is allowed to arrange one.

---

## 1 · A matchday player who is not in the squad

**The owner's case:** somebody turns up on the day and plays for the squad. They are not a member and
may not use the app. The formation should still show them honestly — a number, or a number and a
name — so the picture on the phone is the picture on the grass.

### What already exists

`match_players` was built for exactly this. A row may have **no account** and carry `guest_name`,
`guest_jersey_no`, `guest_preferred_position`, a `squad_id` (which side they play for) and a lineup
slot. The host-add path (`add-player.ts`) already inserts such a row, marks it verified — "the host
adding them *is* the vouching" — and, in a squad match, files it on the side the actor controls.
Placed players in the editor are `match_players` rows, so a guest can already hold a slot.

### What is missing

- **`addPlayerInput` carries a name and a side, nothing else.** The jersey and preferred position
  columns are written by no path. No migration is needed to start using them.
- **A name is mandatory** (`min(2)`). The owner wants a number to be enough.
- **The pitch card draws a name.** A number-only player needs the number to be the card.
- **The add control lives on the match screen roster**, not in the lineup editor, which is where a
  manager is standing when they discover the extra player.

### Shape

Extend the add input with an optional jersey number and preferred position, and require **a name or a
number**. Add "Add a matchday player" to the lineup editor. On the pitch, a card with no name shows
the number; with both, the number and the short name, like every other card.

**Decided 2026-09-22 — a matchday player counts, as host-added players do today.** Adding one can
therefore lock a match that was one short, which is correct when the person is standing there. The
risk the owner accepted knowingly is a placeholder added in advance locking a match early; if that
ever bites, the answer is a rule about *when* an add is allowed, not about counting.

**Size:** small. One contract change, one server path, two screens, no migration.

---

## 2 · A bench

**The owner's case:** nine players signed up, the match is seven-a-side. Two start on the bench, and
the manager moves people as the match goes.

### What already exists

- **Slots are nullable** — a confirmed player with no `lineup_position` is already representable.
- **The lineup stays editable until the scheduled end of the match**, not kickoff. That decision was
  made in August for precisely this reason: "teams get rearranged after the whistle, and the person
  doing the rearranging is exactly the host this guard is protecting the lineup for." So the
  permission for live changes is already there.
- Every write is revision-checked, so two managers cannot silently overwrite each other.

### What is missing

- **Both the server and the demo refuse an incomplete lineup.** `assertCompleteAssignments` requires
  every confirmed player to hold a slot, which is the rule that makes a bench impossible today.
- **Nothing says how many play at once.** The product knows a minimum to lock and an optional
  maximum; "seven-a-side" is not recorded anywhere as such. Settled below: the formation says it.
- **Automatic lineups place everyone.** With nine players and seven places, generation has to choose
  who starts — which is a product rule, not a detail.
- **The editor has no bench area** and no way to swap two players in one action.

### Shape

A bench is a confirmed player with no slot. The save rule changes from *everyone must be placed* to
*nobody may be placed twice, no unknown players, and no more than the side's on-pitch number*. A
substitution is one move: the pair swap, in a single revision, so nobody ever sees an eleventh
player for half a second.

**Decided 2026-09-22 — the formation is the team; there is no separate number.** Whoever holds a slot
is on the pitch and everybody else confirmed is on the bench. Nothing to configure, no column, and no
second source of truth about squad size. The cost the owner accepted: nothing warns a manager who
fields eight in a seven-a-side. The editor can show the count on the pitch, which is a label rather
than a rule.

**Decided 2026-09-22 — the generator benches the latest to confirm.** The people who answered first
get the shirts, which is explainable in a squad and rewards answering early. Generation fills the
slots the formation already has; the first generation for a match with no formation yet keeps today's
behaviour and places everybody.

**Size:** medium. A contract and server rule change, generation rule, editor UI, and the match screen
showing the bench. **No migration** — the formation carries the team, and an empty slot is already
representable.

---

## 3 · Live formation, for the people not on the pitch

**The owner's case:** during the match, the manager updates the formation on the phone and the bench
can see it.

### What already exists

The writes are already allowed through the match (above). The match screen reloads **when it comes
into focus** and when a push notification for that match arrives. Push infrastructure is live.

### What is missing

A screen that is already open never reloads on its own. A player watching from the bench sees
whatever was true when they opened it.

### Shape

While a match is between kickoff and its scheduled end, the match screen refreshes itself on a timer
— fifteen to thirty seconds, and only while the screen is in front. Cheap, no server change, and no
new failure mode. The lineup already carries a revision, so a later pass can make the poll ask only
"has it changed?" if traffic warrants it.

**Decided 2026-09-22 — refresh for everyone watching, push only to the side that changed.** Any open
match screen, on either side, refreshes itself and says "updated just now". A push goes only to the
**players in that match on the squad whose lineup changed** — on the pitch and on the bench — because
a substitution is news to the people it can put on. The opposing squad and onlookers are not notified.
This is narrower than today's lineup notification, which is the work in this piece.

**Size:** small on the client; one server change to narrow who a lineup change notifies.

---

## 4 · The organiser (admin) role

**The owner's idea, parked since 2026-09-16:** somebody who is not a member of either squad arranges
a match between two squads. Both squads accept. Only the organiser records the result. Tournaments
build on this later.

### What exists, and why this one is bigger

Authority today is a two-seat model: the **host** (the person who called the match) and **owners and
managers of the squads on it**. `loadSquadMatchAuthority` computes everything from those. There is no
seat for a person with authority over a match and no membership in either squad.

A squad match also has an asymmetry that the organiser breaks: the **home** squad is whoever created
the match, and only the **away** squad accepts or declines. An organiser has no side, so *both*
squads have to accept — which is a new state for the home side that the settings and the status
machine do not have today.

Result reporting is likewise two-sided: home reports, away disputes within 72 hours. With an
organiser, the reporter is neither squad.

### What it would take

- **A seat.** Either one nullable `organiser_user_id` on the match, or a `match_roles` table
  (organiser, and later referee or scorer). The tournament direction argues for the table; the single
  column is cheaper and would have to be migrated away later.
- **Both-sides acceptance:** a home acceptance timestamp to match the away one, and the status rules
  that follow from it — what a match is before the second squad answers, what happens when one
  declines, and whether an organiser can replace a squad.
- **Permission rewrite in one place:** the organiser may set details and record the result; the
  organiser may **not** edit either lineup or roster. Squad managers keep their own lineups. Both
  squads may dispute the organiser's result.
- **Notifications** to two squads instead of one, and an invitation surface for a squad that was
  entered into a match by a stranger.
- **Abuse:** anybody could name two squads they have nothing to do with. The invitation is the
  defence — a match nobody accepted is nothing — but it is worth deciding whether an organiser
  invitation is rate-limited or restricted to squads that have opted in.
- **A migration**, and a design pass reviewed before any code.

**Size:** the largest of the four, and the only one that needs a written design accepted before
implementation. Two to three slices after that.

**Recommended order:** 1 and 2 and 3 first — they are what the season needs on Saturday — then 4 as a
design pass while they are being reviewed.

---

## What is not in this brief

- Substitution history, minutes played, or anything that counts time on the pitch. A bench makes them
  possible; none of them is needed to show an honest formation.
- Elo (CV-186) stays parked.
- Tournaments. The organiser seat is the groundwork; the bracket is not designed here.
