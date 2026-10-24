Status: submitted

# Board card #367 — a podium place by voting needs three votes; otherwise the podium is by rating

Branch `claude-new/podium-vote-minimum`, base `main` @ `296a20ea`. Owner decision Sat 2026-10-24,
after the 10-23 game. Reviewer: not Claude New.

**Server only, one function: `selectPodiumPlayers` in `apps/web/src/server/match/podium-card.ts`.**
No migration, no contract change, no app update.

## What was wrong

On 10-23, five players had one MVP vote each. Two things combined:

1. **Any vote earned a podium place.** `votes > 0` qualified, so all five competed for the three places.
2. **Equal votes were ordered by match-player id** — a UUID, so effectively random. The third place
   went to whoever's id sorted early, over players with better day ratings.

(Settlement also made all five joint MVPs: `settleMvpContest` awards every player tied on the top
count once the contest has three ballots. That is unchanged — see the open question below.)

## The rule (owner)

- A player is placed **by voting** only with **at least three votes** (`MIN_PODIUM_VOTES = 3`).
- Among them, more votes first; **equal votes are ordered by day rating**, then by how many rated
  them. Equal votes keep a **joint rank**, because a tie in the vote is a joint MVP.
- **Every other place is decided by day rating** ("Top rated"), and when nobody has three votes the
  whole podium is. The card's `source` is "MVP vote" only when someone was placed by voting.
- Unchanged: the per-side MVP quorum, private candidates never promoting a runner-up, rating
  thresholds, and the image version (any change to the podium changes it).

**10-23 under the new rule:** nobody has three votes, so the podium is the three best day ratings
among qualifying players, labelled Top rated.

## Applies to past games too

The podium is built on every read, not stored, so this changes the podium of every revealed game,
10-23 included. Its version changes, so the image re-renders and the app fetches the new one. This
follows the owner's point that 10-23's podium was wrong; it is not the "future reveals only" pattern
of #328.

## Tests

- `podium-card.test.ts` (16): new — a replay of 10-23 (five players on one vote → Top rated by
  rating); exactly two votes places nobody by voting; exactly three does, ahead of better-rated
  players; four joint MVPs seat the three best rated, all rank 1; equal ratings break by rater count.
- `podium-card.database.test.ts` (11), against real PostgreSQL. **Assertion inventory:** three tests
  used one or two votes to earn a place. What each protected, and how it is kept:
  - *votes lead a higher rating* — the fixture now gives Marcus three votes; Theo, made highest
    rated, is placed second by rating. Added: the old 2 + 1 vote split now yields a Top rated podium.
  - *fills the remaining places without duplicates when voting places 1, 2 or 3 players* — extra
    attending voters so each voted player has three votes; same assertions.
  - *home and away ballots never combine; both chairs get one version* — unchanged first half; the
    home side now also needs a third vote for Marcus to be placed by voting (asserted Top rated before
    it, MVP vote after).
  Every other existing assertion is untouched.
- **Mutations 5/5 caught:** any vote places a player again; minimum lowered to two; equal votes by
  id again; rating fill ignores rater count; `source` from the award instead of the places.
- `pnpm -s typecheck` exit 0; `pnpm test:fast` 468 files / 4,172 tests; affected database files
  (podium card, result card version, day ranking) 3 files / 24 tests.

## Open question for the owner

**The MVP award itself is unchanged.** 10-23 still has five joint MVPs in `match_mvp_awards`, and
surfaces that name the MVP from the award (the reveal notice, the match screen's MVP result) still
show all five. If the three-vote minimum should apply to the award too, that is a follow-up: it would
change `settleMvpContest` and, for already-revealed games, needs a decision on whether to rewrite
stored awards.
