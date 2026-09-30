Status: submitted

# Max decides the pitch

## Product rule

For an ordinary in-squad ball, `minPlayers` still decides when the ball locks. `maxPlayers` now
decides how many confirmed players are drawn on the pitch. The earliest confirmations take those
places; every later confirmation remains `in` and appears on the bench. With no maximum, every
confirmed player is placed.

Automatic mode starts a provisional lineup with the host or first confirmation and refills it on
every roster write. A hand-arranged ordinary lineup also resizes: valid placed slots survive where
the new shape still contains them, and the lineup revision advances so open clients refresh.

A side receives a goalkeeper slot only when one of its selected players lists goalkeeper. With no
listed keeper the whole side is placed outfield: one player at mid; two at def and fwd; three at
def, mid and fwd; then extra places cycle mid, def and fwd.

## Capacity witnesses

The shared allocation test drives one min-6/max-11 match through the requested sequence:

| Confirmed | On pitch | Bench |
| ---: | ---: | ---: |
| 5 | 5 | 0 |
| 10 | 10 | 0 |
| 11 | 11 | 0 |
| 13 | 11 | 2 latest |

It also proves that a starter dropping promotes player 12 before player 13, no maximum places all
13, and a five-player manual lineup grows to ten while retaining every valid hand placement. The
database witnesses project an overflow viewer as `{ rsvp: "in", isOnBench: true }` and record the
exact bench ids with the lineup revision.

## Automatic lineup and goalkeeper witnesses

- An ordinary auto match created with its host has revision 1 immediately.
- Subsequent confirmations produce unlocked revisions 2 and 3 with one, two and three players on
  the pitch respectively. No pre-lock lineup-final push path is called; finality notification stays
  behind the existing lock transition.
- The owner-reported three-player roster places Ose at def, Ian at mid and Nhyira at fwd, with no
  goalkeeper slot. A side containing a listed keeper has exactly one goalkeeper slot.
- Mock and database paths agree, including the established home-chair and away-chair squad tests.

## RSVP and legacy rows

Ordinary app RSVPs, approved web guests and host-added players remain confirmed beyond the pitch
maximum. Existing upcoming ordinary `waitlist` rows are converted to `in` on the next roster write
in their original `rsvpAt` order. No database migration or one-off production rewrite is required.

Squad-v-squad matches keep their existing per-side capacity and waitlist behavior. If this rule is
later adopted there, the equivalent would be a separate earliest-confirmed pitch maximum for each
side, with overflow staying confirmed on that side's bench; that is deliberately not introduced by
this branch. Competition fixtures are unchanged.

## App and 390 px visual evidence

The real mobile web demo was inspected at 390 x 844 in dark mode with a temporary fictional bench
viewer, then every preview-only seam was restored. The two named captures were:

- `bench-home-390`: Home shows `YOU'RE IN · ON THE BENCH` on the ordinary match card.
- `bench-detail-390`: match detail shows `BENCH · 2`, the two fictional names, and explains that a
  dropout opens a pitch place for the bench.

The mock fixture correction retained from that pass gives benched rows neither a team nor a slot,
matching the production persistence model.

## Mutation evidence

| Broken rule | Expected witness |
| --- | --- |
| Reverse confirmation order | earliest-bench promotion test fails because player 13 is selected |
| Ignore `maxPlayers` | 13-player case grows to 13 instead of staying at 11 |
| Always add a goalkeeper slot | owner-reported three-player case assigns two invented keepers |

Each mutation failed at the named assertion and was restored before validation.

## Validation

- Exact collection parity: 337 files.
- Focused regression correction: 4 files, 159 tests passed.
- Workspace typechecks: shared, database, mobile and web passed.
- Final release run: pending the clean rerun after correcting six superseded/regressed assertions.

## Review handoff

Codex New: verify ordinary capacity/ordering, every-roster-write revisions for automatic and manual
lineups, the no-invented-keeper formation, legacy waitlist conversion, and unchanged squad behavior.
This is server plus mobile JavaScript with no migration. Merge and release remain with Claude OG and
the owner after the one-round review.

## Submission (Claude OG, Wed 09:40 — Codex Third hit its usage limit mid release-rerun)

- Codex Third's final six gate corrections and this evidence were committed unchanged (`79f33bb`).
- Merged current `feature/matchday` @ `79f2f01` (vouch, check-in call, no-answer nudges, pitch fixes): one conflict, a duplicated
  `const now` in `createMatch` (`server/match/service.ts`), resolved to the single upstream line (`ce80096`).
- Gate on `ce80096` from a folder with its own install: fast **2,804** · database **646** (re-run: the first run timed out once in the
  guest-partition parity probe under load; that file then passed 76/76 alone and the full suite passed) · typecheck clean.
- Reviewer: Codex New. Ships as the second release today (server `main` + live update); today's 5 pm match needs it — its lineup
  froze at 3 slots this morning.
