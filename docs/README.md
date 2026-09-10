# Docs

Everything that was loose at the repo root, filed. **Two files deliberately stayed at the root**
and should not be moved here:

- **[`WORKPLAN.md`](../WORKPLAN.md)** — the live coordination board. Every agent seat polls it at
  a known path on every cycle, §12 is the dispatch section, and its own standing rule is that it
  is *only current on `main`*. Moving it would break the one file the whole process depends on.
- **[`README.md`](../README.md)** — the repo's front door.

`CLAUDE.md` and `AGENTS.md` under `apps/*` also stay where they are: those are loaded by tooling
from a fixed path, and `apps/web/AGENTS.md` is rewritten by `next dev` on every run.

---

## `release/` — shipping, and the App Store

The current release run. Start with the checklist.

| File | What it is |
|---|---|
| [`SAFE_WHILE_18_IN_REVIEW.md`](release/SAFE_WHILE_18_IN_REVIEW.md) | **Temporary safety boundary while build 18 uses the live backend.** Mechanical protections, trust rules, and expiry gate |
| [`APP_STORE_RELEASE_CHECKLIST.md`](release/APP_STORE_RELEASE_CHECKLIST.md) | **The current plan.** Build status, EAS quota, storefront and pricing decisions |
| [`APP_REVIEW_2_1_REPLY.md`](release/APP_REVIEW_2_1_REPLY.md) | The Guideline 2.1 reply to send, and the flag to set before sending it |
| [`RECORDING_DIRECTIONS.md`](release/RECORDING_DIRECTIONS.md) | How to shoot the review screen recording, including the prep that makes it possible |
| [`APP_STORE_SUBMISSION_ANSWERS.md`](release/APP_STORE_SUBMISSION_ANSWERS.md) | Answers already given in App Store Connect |
| [`DEVICE_PASS.md`](release/DEVICE_PASS.md) | Real-device verification passes |
| [`ANDROID.md`](release/ANDROID.md) | Android status — not part of the current release |

## `agents/` — how the seats work

Read your own handoff before acting, then the board. **Where a handoff and the board disagree, the
board wins** — it moves many commits a day and the handoffs do not.

| File | What it is |
|---|---|
| [`HANDOFF_CLAUDE_NEW.md`](agents/HANDOFF_CLAUDE_NEW.md) | Claude New's seat: role, gotchas, the branch monitor |
| [`HANDOFF_CLAUDE_OG.md`](agents/HANDOFF_CLAUDE_OG.md) | Claude OG's seat |
| [`HANDOFF_CODEX.md`](agents/HANDOFF_CODEX.md) | The Codex seats |
| [`QUESTIONS.md`](agents/QUESTIONS.md) | Decisions blocked on the owner. Surface these when they return |

## `product/` — what is being built and why

| File | What it is |
|---|---|
| [`PLAN.md`](product/PLAN.md) | The full product and technical plan. Sections are cited across the codebase as "PLAN.md §N" |
| [`DESIGN_DIRECTION.md`](product/DESIGN_DIRECTION.md) | The palette and the standing design rules. Cited from source docblocks |
| [`FUTURE_PRODUCT_BRIEF.md`](product/FUTURE_PRODUCT_BRIEF.md) | Beyond v1 |
| [`SQUADS_BRIEF.md`](product/SQUADS_BRIEF.md) | The squads feature brief |
| [`VISIBILITY_BRIEF.md`](product/VISIBILITY_BRIEF.md) | Squad and profile visibility |

## `runbooks/` — operational procedures

| File | What it is |
|---|---|
| [`RUNNING.md`](runbooks/RUNNING.md) | Running the apps locally |
| [`SQUAD_RENAME_RUNBOOK.md`](runbooks/SQUAD_RENAME_RUNBOOK.md) | The squad rename procedure |

## `assets/` — asset generation

| File | What it is |
|---|---|
| [`REMAINING_PLAYER_PROMPTS.md`](assets/REMAINING_PLAYER_PROMPTS.md) | Demo avatar prompts and the player-to-image mapping |

---

## A note for anyone chasing a reference

Source docblocks and older `WORKPLAN.md` entries cite these documents **by bare name** — "see
`PLAN.md` §8", "`DESIGN_DIRECTION.md`'s rule". Those were left as they were: they name a document
rather than a path, so they are still accurate, and rewriting hundreds of historical board entries
to carry new paths would edit a record that is supposed to be append-only. If a citation names a
file you cannot find at the root, it is in one of the folders above.
