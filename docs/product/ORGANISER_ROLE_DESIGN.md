Status: draft — owner decisions needed before any code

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

### 5 · Abuse

Anyone could name two squads they have nothing to do with. The invitation is the defence: a match
neither squad accepted is nothing, and it expires with its own kickoff. Worth deciding whether an
organiser invitation is rate-limited per person per day. Blocking already prevents contact between
individuals; a squad that never accepts is never bothered again.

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

1. **May the organiser also play?** The clean rule is no — they adjudicate. Allowing both means the
   result reporter is also on the pitch, which is the thing the role exists to avoid.
2. **Can a squad hand its own match to an organiser**, or is an organiser-arranged match always
   created by the organiser? The second is simpler; the first is what a league secretary would want.
3. **What does the organiser see of each squad?** Proposal: exactly what an onlooker sees — each
   squad's lineup only if that squad shares it — plus the result controls. Anything more re-opens the
   privacy question the squad-vs-squad work settled.
4. **Does this need to be in v1**, or does it follow the release? It is the only one of the four
   matchday items that needs a migration on production, and production migrations are the owner's to
   run.
