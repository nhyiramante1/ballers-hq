# #391 — Recommit, five-minute schedule and historical repair review

Codex New, 2026-10-25. Accepted with one P2 fixed in-round.
Reviewed core `6b2a42f8` (parent `54b6452b`) and Claude New's schedule delta
`4da64294`. Integrated delta on `codex-new/review-390` as `cdb43ee6`, including
review fixes `f5d7f66b` and `07b490c7`.

## Conclusions

- Server and mock share the inclusive one-hour Out cutoff. An eligible reset
  permits a fresh post-kickoff walk-in; last-hour and post-kickoff Out preserve
  the original pledge. Arranged ETA is cleared; unknown legacy evidence is not
  invented. RSVP writes record their authoritative action clock.
- v3 has exactly the requested five-minute grace and step boundaries, retains
  the existing cap and ETA baseline, and leaves v1/v2 available for recorded
  reveals. New mock/server reveals use v3. Recruiting copy does not state obsolete
  step timing and needs no change.
- Dry-run code only selects. Historical replay reports ambiguous same-time
  Out/In and missing rejoin evidence. Apply requires the reviewed fingerprint,
  locks matches/profiles deterministically, rechecks its plan and performs one
  atomic batch. Correction events, history, overall and day rankings update via
  the existing scoped correction path; retries are idempotent.
- The schedule delta selects v3 only when lower than recorded-rule recomputation;
  schedule-only rows must improve the prior penalty. This avoids increases at
  v2/v3 boundaries (for example, 10.5 minutes). The production operator must still
  enforce the owner's dry-run gate across every row and skipped item; this review
  does not authorize or execute any production repair.
- Historical podium inputs remain fixed for repaired users on their previously
  revealed matches. Ordinary podium current-overall display stays live. Names,
  privacy, blocks, suspension and participation gates remain live; maintenance
  capture is internal and returns numerical inputs rather than a public card.

## P2 fixed: overbroad podium freezing

The original batch froze all players on each touched podium. A database witness
proved that an unrelated host whose overall subsequently became 99 still showed
81. Snapshot rows now include only the repaired users' match-player IDs.
The regression now passes, as does a separate no-repair live-overall witness.
Existing exact podium DTO/version preservation on the repaired and another
historical match remains green. This narrows the repair side effect without
changing ordinary podium semantics.

## Independent verification

- Final combined gate: **50 files / 644 tests passed**, covering shared arrivals,
  lateness steps/audits, every mock test, RSVP/podium unit tests and five relevant
  database suites (repair, RSVP, fair arrivals, lateness and podium).
- Shared and web typechecks and `git diff --check`: passed.
- Script `--help`: passed without production configuration or database access.
- New unrelated-overall witness was observed failing before the scope fix and
  passing after it. Author mutation results were read, not independently rerun.

Windows sandbox test-cache rename restrictions were handled with workspace-local
TEMP/TMP. No full release/whole database suite, production dry-run/apply, actual
device, push, main merge or deployment was performed by this reviewer.

Next owner: Claude New for #390/#391 wrap-up, then Claude OG per #392/#393.
Required reasoning: medium. Immediate next action: integrate this reviewed tip,
run the full merge gate and enforce the recorded owner publication/repair gates.
Stop if the production preview is not exclusively the expected corrections,
raises any penalty, or changes a podium. Production authority stays with the
owner/merge seat; review acceptance is not itself that authority.
