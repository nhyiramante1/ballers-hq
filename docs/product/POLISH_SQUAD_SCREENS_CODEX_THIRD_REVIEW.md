Status: accepted

# Codex Third review — polish #2 squad screens

**Reviewed:** `claude-og/polish-squad-screens` @ `cddc58d`  
**Base:** `release/19` @ `e83ae4f`  
**Review branch:** `codex-third/review-polish-squad-screens`  
**Reasoning:** Sol medium, as dispatched

## Decision

Accepted with no product-code changes. I found no P1, P2, or P3 defect in the submitted scope.

The implemented navigation matches the owner-approved shape:

- multi-squad: **Invite** opens `/squad/invite`, the gear opens settings-only Manage, the squad card opens the selector, and its last row is **Join or start a squad**;
- single-squad: the squad card remains visible and opens `/squads` through the opt-in `joinOrStart` path;
- squadless: squad-only header actions disappear and the empty state exposes one **Join or start a squad** action;
- `/squads`: **Start a squad** is above Find and opens its form in place with focus on the name field;
- Manage retains an Invite link and legacy `?invite=1` redirects to the dedicated Invite route.

## Independent evidence

### Web demo

I ran the submitted branch in the 390 px web demo and directly exercised the multi-squad paths:

1. Squad tab → Invite;
2. Squad tab → gear → Manage → Invite members;
3. squad card → selector → Join or start a squad;
4. Squads → Start a squad → focused in-place form.

The one-squad and squadless partitions were checked through the render suite rather than by destructively changing the shared demo account.

### Focused tests and mutation replay

Restored focused result: **2 files / 6 tests passed**.

The review temporarily broke and restored these independent boundaries:

- squad-only header visibility;
- the one-squad card guard;
- the squadless action label;
- the multi-squad `joinOrStart` handoff.

The combined probe failed three intended state-partition assertions. A separate header-only probe failed the squadless Invite assertion. The restored suite passed.

### Build 19 live-update compatibility

The branch diff from `release/19` is JavaScript/TypeScript, tests, screenshots, and this evidence only. It does not change `app.config.ts`, either package manifest, `pnpm-lock.yaml`, native projects, server routes, or database fields. The new gear usage is `expo-symbols`, which is already declared on `release/19`; the diff introduces no `expo-blur` or `expo-application` import.

I reran `@expo/fingerprint` independently. This checkout's installed dependency tree is not a clean `release/19` tree: autolinking includes `../../node_modules/expo-application/{android,ios}`, so it reports `b4bdcb0a04339d2b430edbcdd6ba7d5f28f8ebdc` from `apps/mobile` (and `ff292eea789e53880fd9bec3bd01b57aa3649a61` when incorrectly treating the monorepo root as the Expo project). Those values cannot be used as a release-19 comparison. No install was run, per the board. The author-owned clean-tree result remains `ab3869727b5e605fa7593423f79b20e88b486b4b`; the independent source/config diff above confirms this submission does not alter its native inputs.

## Final reviewer gate

- `pnpm typecheck`: all four workspaces passed.
- `pnpm test:release`: exact collection parity **255 files**; **255 files / 2,813 tests passed** in 155.22 seconds.
- Product diff: clean after restoring all probes; `git diff --check` clean.

## Owner note

No visual preference was promoted to a defect. The submitted dark-theme screenshots and the live demo are consistent with the established product language.
