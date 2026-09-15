Status: accepted with fixes

# CV-187 slice 4 — Codex New one-round review

This is a High server/public-result visibility boundary reviewed at Sol Medium under the owner-mandated active protocol. I reviewed the complete `codex-og/cv-187-slice-4-visibility` submission at `aa122c0` and fixed one P2 on this review branch. The authored source starts at accepted slice 3 `4bad544`; that commit is an ancestor of current feature `e40f224`, and a read-only merge-tree composition of this review tree with that feature tip is conflict-free. No feature or main branch was edited.

## Decision and correction

- Accept the final-only public projection: pending, disputed, unreported and closed-unreported states do not enter the public result shape. Outcome and paired scores are the only public result fields; revision, actor and deadline remain private.
- Accept the server's participant split: home and away active members see the contested result, while an authenticated rostered non-member does not. The final, undisputed result becomes visible at the exact challenge deadline. The mobile copy names the squad side rather than the actor.
- P2 corrected here: the mock used raw `memberIds` (and archived owner/manager role flags) for contested-result access, so an archived squad member could still read a pending claim. The server's membership query excludes archived/suspended squads. The mock now uses the same active-membership boundary, retaining the server's explicit host exception. Home and away archive/recovery witnesses were added; the author's mock was red before correction, and the server/mocked pair is green afterward.

## Validation

- Both chairs: the server test covers pending visibility to home/away controllers and home ordinary membership, then archive/recovery on each side. The mock independently covers archived home ordinary and away owner access. Public tests cover final and disputed states.
- Focused matrix: 7 files / 104 tests passed, including server database, mock, wire/contract, public route/page, and mobile match screen.
- Scoped typechecks: shared, db, web and mobile passed with direct `tsc --noEmit` on each project. `pnpm typecheck` attempted but its automatic dependency check refused the temporary local-runtime junction (`ERR_PNPM_UNSAFE_MODULES_DIR`); no install was run.
- Collection parity: 247 files passed. `pnpm test:release` was attempted and hit the same dependency-safety refusal before collection; the equivalent unchanged five-project Vitest configuration was run directly from the installed local runtime. Full result is recorded below.
- `git diff --check` passed. No migration, real database, Build-18 artifact, runner, feature, or main mutation.

Full reviewer release result: **247 files / 2,692 tests passed in 261.98 s** on the corrected review tree. This was the one full reviewer suite run, after collection parity and focused checks; no runner, worker, or harness setting changed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium under the active protocol, with later independent High pass if the owner requires it. Immediate action: integrate this accepted-with-fixes review branch into the feature line and run the merge gate. Following-stage blocker: the merge seat's accepted-feature validation and owner release authorization; no main or production action is authorized here.
