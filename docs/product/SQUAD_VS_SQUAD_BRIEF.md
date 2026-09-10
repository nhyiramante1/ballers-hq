# Squad vs squad — design brief

> **Status: planned, not authorised to build.** Every decision below is the owner's, taken
> 2026-09-09. **Three frozen files must be unfrozen before any of it can be written** — see the gate
> below. Nothing here is a schema change; it is the argument for one.

---

## The gate, first, because it blocks everything else

`contract.ts`, `schema.ts` and `migrations/**` are frozen. **This layer needs all three**, and the
standing rule is to stop and say so rather than build half of it:

| File | Change | Why it cannot be avoided |
|---|---|---|
| `schema.ts` + a migration | `matches.away_squad_id` | A match binds to exactly one squad today: `squadId` is `NOT NULL` with an FK to `squads`. |
| `contract.ts` | `awaySquad` on `matchDetailSchema` | The client cannot render two sides from a payload that carries one. |
| `contract.ts` | `"squads"` added to `TEAM_MODE` | `TEAM_MODE` is `["auto","draft","none"]`; the balancer branches on it. |

**Nothing else is frozen.** Once those three land, the rest is ordinary work in unfrozen files.

**Note the migration is additive and nullable**: `away_squad_id` null means "an ordinary match",
which is every match that exists today. No backfill, and no behaviour change for one-squad balls.

---

## What the owner decided

1. **The away side is a real second squad.** Not invited individuals, not a separate challenge
   table. `matches.away_squad_id`.
2. **Teams are fixed to squads.** New `teamMode: "squads"`. The balancer stops mixing sides.
3. **Uneven sides play short, and the screen says so plainly.** No borrowing, no blocking the lock.
4. **Control is the host plus the owners and managers of *either* squad.** Authority comes from the
   existing `SQUAD_ROLE` (`owner | manager | member`), not from a new "captain" concept.
5. **Either side may cancel outright.** In the owner's words: *"the away squad and home squad are
   equally as important in playing the game… them saying they won't play is their own decision that
   the home team can't do anything about if the away team genuinely doesn't want to play."*
6. **Cross-squad rating is undecided** and is deliberately out of the first cut — see *Deferred*.

---

## What changes, concretely

### Visibility — the smallest change of all

```ts
// match/service.ts, today
or(
  inArray(matches.squadId, mySquadIds),
  inArray(matches.id, myRosterMatchIds),
  eq(matches.hostId, userId),
)
```

**One more clause** — `inArray(matches.awaySquadId, mySquadIds)` — and the away squad's members can
see, RSVP to, and open the match. Everything downstream of visibility already works off the roster.

### Teams — the balancer stops choosing sides

`balanceLineup` exists to *mix* players so the two sides have comparable total rating. Under
`teamMode: "squads"` that is exactly what must not happen. The split is given; only **positions
within each side** remain to be assigned.

**CV-167's cost function survives unchanged** — it prices a position by distance along
`gk · def · mid · fwd`, which is a per-side question. **CV-168's rating balance does not**: with the
split fixed, an imbalance is a fact to report, not something a solver can fix. `lineupBalance` and
`unevenSidesNote` already report rather than adjudicate, so they carry over.

### Control — one predicate, not a rewrite

Today `isHost` gates add-player, guest approval/rejection, attendance, lock, cancel. Under this
layer the predicate becomes *host, or owner/manager of either squad*. **One shared function**, used
everywhere `isHost` is used now — not a fresh check per call site, which is how the two account
deletion loops drifted apart and cost four probes to find.

### Cancellation — the message must say who

Either side can cancel. **`match.cancelled` already carries a reason**, and the existing reasons name
their cause (account deletion, squad departure). A squad-vs-squad cancellation must say *which squad
withdrew*, or the other squad's members get a ball called off with no explanation.

---

## Slices, in order

Each is independently reviewable and leaves `main` green. **No slice depends on a later one.**

1. **The frozen-file slice.** `away_squad_id` (nullable), `awaySquad` on the contract, `"squads"` in
   `TEAM_MODE`. No behaviour. Proves the migration is additive and every existing match still reads.
2. **Visibility.** The fourth `or` clause, server and mock together, pinned on both sides. A member
   of the away squad can see the match; a stranger still cannot.
3. **Creation.** Choosing an opponent squad when calling a ball. Needs a decision on *how* the
   opponent is found — see *Open* below.
4. **Control.** The shared authority predicate replacing bare `isHost`, including cancellation by
   either side with a reason that names the squad.
5. **Teams.** `teamMode: "squads"` — sides fixed, positions assigned per side, `unevenSidesNote`
   reused for a short side.
6. **The screen.** Two named sides rather than colour-only teams; the roster grouped by squad.

---

## Traps specific to this codebase

- **Mock and server must change together, every slice.** Six divergences have been caught one at a
  time by reviewers; the parity probe is still an open build-17 item. Every slice above touches
  `packages/shared/src/mock/index.ts` as well as the server, and **a rename-style test that
  distinguishes the two implementations is worth writing before the code.**
- **`loadMatchForUpdate` checks the match's squad is active.** With two squads, it must check both —
  and CV-175 proved that path can abort account deletion. **Whatever it does when the away squad is
  suspended must be decided, not inherited.**
- **Account deletion walks matches twice** (hosted, and every match you played in). A second squad
  adds a third relationship. Both loops now skip an unloadable match; a new one must not
  reintroduce the abort.
- **Host transfer requires an heir from the match's own squad** — the CB-7 orphan rule. With two
  squads, "own squad" is ambiguous and must be stated.
- **`campus-ball-og` is the owner's build tree** and shares this worktree's `node_modules`.
  Typecheck results move when the other tree does; check where `@campus-ball/shared` resolves before
  believing a number.

---

## Deferred, deliberately

**Cross-squad rating.** The owner: *"not sure for now… have it as an option that you give permission
for maybe per match or a global permission of allowing opposing squads to rate you."*

**That phrasing is opt-in, which settles the default without settling the feature:** until the
permission exists, **you rate your own squad only.** Opt-in later is additive; shipping
everyone-rates-everyone now and restricting later would be a removal, and would mean one squad could
move another squad's numbers before anybody agreed to it.

Whether the permission is per-match or global, where it lives, and whether opponent scores feed the
headline rating are all a separate brief.

---

## Open, and needed before slice 3

**How is an opponent squad found and does it consent?** Not yet asked, because it does not block
slices 1, 2 or 4. The options are not equivalent: a squad that can be named as an opponent without
agreeing has been volunteered for a game, and squad search is already public and immediate-join.
Worth settling before creation is built.
