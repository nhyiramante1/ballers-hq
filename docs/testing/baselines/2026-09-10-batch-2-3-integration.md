# Batch 2/3 integrated checkpoint

Integrator: Codex New, Astra High (owner override, 2026-09-10).
Tested clean commit: `bb758487f303186298629805be434cfcf7de6b48`.
Program base: `425f61d`; current main merged: `fce9ed5`.

The four owner-designated inputs were merged in order, preserving their histories:
`7fe2407` (corrected database classification), `e958204` (pure-to-fast plus review),
`42ed7a5` (route composition plus review), and `f8e8560` (accepted exact redundancy).
All merges were conflict-free. The persistence-mechanical branch is excluded.
The designation in `BATCH_2_3_COMBINED_INTEGRATION_DISPATCH.md` supplies the acceptance
of these inputs; this checkpoint does not invent an additional classification-review SHA.

## Retained first release result

Command: `npm.cmd run test:release -- --reporter=default --reporter=json
--outputFile.json=C:/Users/nhyir/Experiments/campus-ball-db-sweep-evidence/integration-release.json`.
The npm command invokes the existing package script without installation.

| Evidence | Result |
| --- | --- |
| Collection parity | 207 exact paths, no duplicate or classification drift |
| Lanes | 35 packages-fast, 88 web-fast, 58 mobile-fast, 26 database |
| Files / tests | 207 / 2,063 passed |
| Vitest / command wall time | 68.18s / 71.044s |
| 90-second release threshold | Met in this single sample |
| Shared, DB, web, mobile, benchmark-tool typechecks | Passed |

Node 24.16.0; Vitest 4.1.10; Windows reference machine; database default one worker.
Started 2026-09-10 16:36:27 America/New_York. Fresh execution worktree and first release
process there, following collection and typechecks; OS/dependency caches were not cleared.
No competing test run was started by this task. Other desktop/Node processes were present;
external agent activity was not controlled. Therefore older 105.8s/206.5s samples are not
comparable proof of improvement. Fast cold/warm and affected thresholds were not measured here.

Existing installed dependencies were linked locally. Initial typechecks reported missing
workspace links and expo-location; links to already-installed packages resolved these before
the release run. No package or lockfile changed. The complete release command ran once;
there was no failed assertion or hook timeout and no rerun.

## Handoff

This checkpoint validates only the integrated inputs. The subsequent database-groundwork
branch needs its own independent review and reviewer-owned release gate.

Next owner: Codex New, Astra High — implement the owner-approved database groundwork.
Following-stage gate: independent review of new work before shared-program publication;
the program remains separate from main until the release owner clears it.
