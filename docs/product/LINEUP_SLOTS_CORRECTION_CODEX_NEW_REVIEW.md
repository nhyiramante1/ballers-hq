Status: accepted with fixes

# Lineup slots correction — Codex New re-review

This is a High-risk shared generation/slotting boundary reviewed at Sol Medium under the owner-approved ACTIVE ASSIGNMENTS protocol; an independent High pass remains available if the owner requires it. Source `claude-og/lineup-slots-correction` at `b63c9eb`, built on the original Codex New review branch `28c4363`. Review branch: `codex-new/review-lineup-slots-correction`.

The original P1 is closed. The remaining-position-count recurrence does not assume a 16-player side: its state is the ordered player index and four remaining counts; each transition consumes one available position, and reconstruction gives distinct ordinals in sorted player-ID order. The tie rule retains the earlier canonical position on equal cost, matching the old bitmask's lowest available slot rule. The prior 34-player ordinary and 17-player home/away witnesses pass. I added a reachable 40-player ordinary-capacity witness: all 40 players and 20 distinct slots per chair return without a throw. The owner-reported seven-player optimum, specialists, and neutral tie tests remain green. A focused one-test 40-player run took 674 ms of test time in this local sample; this is not a production SLA or a whole-suite speed claim. A later focused full-file run took 1.86 s under varying machine load. Exact side slotting inside speculative team swaps is bounded here by the application's 40-player ordinary maximum, and no new performance blocker was observed.

I made one P3-only factual comment correction on this branch: a 20-player side has at most 784 remaining-count vectors, not approximately 16,000. This changes no executable behavior. The new 40-player test and this comment correction are the only reviewer source changes; there is no design disagreement or remaining P1/P2 finding.

## Gate and chair evidence

| Check | Result |
|---|---|
| Focused shared lineup file (including home, away, 34 and 40) | 38/38 passed |
| Focused web lineup and generate routes | 2 files / 10 tests passed |
| TypeScript projects: shared, db, web, mobile | all four passed |
| Collection parity | exact, 245 files |
| Reviewer single full release run | 245/245 files, 2,711/2,711 tests passed; 251.36 s |

The review checkout has no local install. The installed dependency tree and pre-existing generated Next declarations were linked read-only; temporary package aliases resolved imports to this review branch's current shared/db source. Vitest's five original projects, lane inclusion, and worker settings were preserved. `pnpm` refused its auto-install/status-check path against that external junction (`ERR_PNPM_UNSAFE_MODULES_DIR`), so the gate used the equivalent direct TypeScript and Vitest binaries plus the unmodified collection-parity script; no install was attempted. The temporary resolver file and links are removed before the final commit. A separate Node process appeared during the full run, so the elapsed time should not be compared as a controlled benchmark. No feature/main merge, migration, production database, build, preview, deploy, or publication outside this scoped review branch occurred.

Next owner: Claude OG — Sol Medium merge seat; integrate the accepted correction plus reviewer witness/comment only after the designated review/feature gate. Following-stage blocker: owner/merge-seat publication rules; this reviewer has not merged it or reviewed any of its own authored feature work.
