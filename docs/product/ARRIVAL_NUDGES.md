# #273 — After kickoff: keep asking the missing players, and show who's here

Status: submitted. Author: Claude New. Branch: `claude-new/arrival-nudges`.
Base: `origin/main` @ `3fdd95ee` (merged in; the nudges half of this card is already on `main` as
`04f7bcf8`).

**The problem, in the owner's words:** kickoff was 5 PM and many came much later; today the squad
phones people to ask where they are. This is that phone round, and the pitch that shows who made it.

## The nudges

Six asks at kickoff **+10, +15, +20, +30, +40, +50**, to confirmed players who have not arrived.

**Six kinds, not one kind fired six times.** `reminderDeduplicationId` is `${matchId}_${kind}`, and
that determinism is what stands between a squad and a duplicated push — so two messages that must
both arrive cannot share a kind. The +10 keeps the live `checkin_nudge` name, because renaming it
would orphan the dedup ids of matches with messages already in flight.

**Copy is indexed by position in the series**, so a line can never repeat for a player and nothing
has to be stored per player to guarantee it. Minutes come from the *scheduled* offset, never from
`now`: QStash promises not-before, not punctuality, and a retried message must not announce a
lateness its own schedule contradicts.

**Three answers** on the existing check-in category, registered from JavaScript — so build 20's
runtime is untouched and this ships as a live update. `I'm here` / `On my way` / `Not coming`, the
last `isDestructive` because after kickoff it lands in the late-drop window and records a no-show.
All three open the app; none writes from the notification, which is what lets the cost be stated on
screen and confirmed rather than crammed into a button label.

**Why three and not five:** the ETA of 5/10/20 as separate buttons is five actions, and iOS surfaces
only the first couple before a reader has to expand. The answer that must never be buried is the one
that frees a place.

## On my way

`match_players.on_my_way_at` + `on_my_way_eta_min`, with a both-or-neither check constraining the
ETA to 5/10/20. **Two columns rather than one expiry instant**: the squad is shown the answer the
player gave, and an expiry can say when a promise ran out but not what was promised.

**Nothing clears the pair on arrival.** `checked_in_at` and `attendance` already answer "are they
here"; erasing a lapsed promise would destroy the one fact worth keeping — somebody who said five
minutes three times and never came is exactly the signal the reliability maths exists for.

`onMyWayIsPending` pauses the series **until the ETA passes**, not merely because an answer was once
given. The boundary lives in `shared` so the nudge filter and the match screen cannot disagree about
when chasing resumes.

**A lapsed promise stays visible as what it was** — `On my way · 10 min` becomes
`Said 10 min, 22 min ago`. A disappeared promise is indistinguishable from never having answered,
which would convert "told us and did not come" into "said nothing": flattering the one player it
describes at the expense of the ten deciding whether to start without them.

## The pitch

Markers fade to 45% with a clock badge when a confirmed player has not arrived, on **both** pitches —
they share `LineupMarkerContent`, so this is one change.

- **Dimmed, not hidden.** Absent says "not picked"; faded says "picked, not here yet".
- **A clock as well as opacity**, because colour alone is not an accessible signal and a shirt at 45%
  on a green pitch is easy to misread as a rendering artefact.
- **Gated on `status === 'live'`**, deliberately *not* the screen's `live` flag — that one is
  `showsPreMatchSections` and would grey out every marker on a match nobody has travelled to yet.
  `live` is also exactly when `reminderDisposition` marks a nudge due, so the pitch fades precisely
  the players being asked where they are.

## One rule, three readers

`playerHasArrived` moved out of `notify.ts` into `shared/match-rules`. Three surfaces need that one
answer — who gets asked, how many are said to be waiting, who is dimmed — and two copies means a
push that contradicts its own recipient list, or a pitch that disagrees with the server.

It tests `checked_in_at` **and** `attendance`. #271 has since made a vouch write a timestamp too, so
the first half would now be sufficient for anything vouched from here; the second stays because rows
written before that change still have a null timestamp, and a predicate that depends on a repair
having run fails quietly on whatever the repair missed.

## Fixed on the way through, both pre-existing

**`parseReminderBody` would have refused every new nudge.** It validated `kind` against six
hand-written literals — the whole vocabulary at the time, so it looked exhaustive and was right by
coincidence. Any kind added later would have been published, delivered by QStash, and thrown away at
the webhook, with nothing failing except the squad not being asked. `ReminderKind` now derives from
`REMINDER_KINDS` with an `isReminderKind` guard, and its test iterates the vocabulary.

**Vouched players kept being chased.** The filter tested `checked_in_at` only, but a vouch wrote
`present` with a null timestamp.

## Checks

- `pnpm -w test:fast`: **394 files / 3,486 tests pass**, exit 0.
- `pnpm -r typecheck`: all four workspaces, **0 errors**.
- Full `test:release` not run: owner's instruction that feature branches do not need it.
- 21 new tests: the shared arrival rules, `arrivalStatusLabel`, and the marker's fade.

## Seen in the running app, not only asserted

Driven through the demo on an Expo web preview at 393x852, dark.

- **Home's check-in call** offers all three answers, the two quieter ones below the card.
- **The ETA sheet** (5/10/20) opens from Home's "On my way" — the same destination the
  notification action resolves to.
- **The roster line** shows `On my way · 10 min`, and thirteen minutes later the same row read
  `Said 10 min, 13 min ago`: the lapsed form, in the app, unprompted.
- **The pitch, live, mixed**: three players at full strength, four faded with clocks. The mixed
  case is the real one and it was worth rendering — the fade is a per-marker pure function with no
  shared state, so all-or-nothing is unreachable, but that is an argument and this is a picture.

**Three defects the running app caught that the tests and a text read did not:**

1. `On my way · 10 min` in the roster caption wrapped onto five lines and crushed the name to
   `M…`; held to one line it truncated to `ON…`. It now has its own full-width line. The copy was
   not shortened to fit — the owner's card specifies that sentence for the squad to read.
2. The owner then spotted that `ALWAYS THERE` was squeezing every name (`Theo Bra…`), which
   predates this card. The whole marks row moved under the action — **the whole row, not just the
   badge**, because splitting it is what CV-116 fixed and `roster-marks-layout.test.ts` guards.
3. **The clock badge was inside the fade**, so the signal compensating for 45% opacity was itself
   drawn at 45%. Opacity multiplies down a subtree and a child cannot undo it, so the fade moved
   onto the drawn player and the clock became its sibling. A test now asserts the clock is never
   inside anything faded.

**A demo characteristic found on the way, not introduced here and not fixed here:** the demo's
clock is frozen. `state.now` is set once when the demo is entered and moves only via `advanceTo`,
so a demo match never reaches `live` by waiting — the check-in callout says "BALL IS ROLLING" from
the device clock while the status stays `locked` from the mock's. Capturing the live pitch needed a
temporary local patch to advance that clock and seed three arrivals; **both edits were reverted and
are not in this branch.**

## Not verified by me

- **No device, no real APNs.** The three notification actions exist in code and have never been seen
  on a physical lock screen. Whether "Not coming" sits behind an expand on iOS is a guess until then.
- **No production data.**
- **The migration is not written and its number is not chosen** — WORKPLAN §5 reserves that for the
  merge seat. `packages/db/src/testing.ts` carries the columns and the constraint on the existing
  temporary bridge; **the bridge must be deleted in the same change that adds the migration**, and
  whoever does it should diff the two rather than trust either.
