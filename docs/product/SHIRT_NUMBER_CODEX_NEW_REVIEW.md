Status: accepted with fixes

# Shirt-number prominence — Codex New review

## Scope and verdict

- Author commit: `claude-og/shirt-number-pick` / `feature/matchday` at `9c4c3a93`
- Review branch: `codex-new/review-shirt-number`
- Verdict: accepted with reviewer-owned test coverage. No product defect, P1, design disagreement, native, schema, migration, dependency, production, build, or deployment change was found.

The implementation makes the optional value discoverable without making it mandatory. Account/setup replaces the plain field with one card, keeps free typing for every valid 1–99 number, and offers the ordered one-tap set 7, 9, 10, 11, 14, 23. A numberless owner sees a faint question mark in the existing jersey number slot and can open Account by pressing the shirt. Once a number exists, the shirt returns to being an image rather than an unexplained navigation control. Organising mode continues to omit player-only nickname, shirt-number, and position fields.

This was a `Sol · medium` one-round review. The feature is presentation and already-decided interaction behavior; the reviewer added the missing behavioral witnesses and performed the required 390 px pass.

## Reviewer fix: close the evidence gap

The submitted four-file change had no focused tests. The review adds:

- an exact ordered quick-number witness and one-tap callback check;
- selected and disabled radio accessibility-state checks;
- the two-character numeric input boundary and disabled-save state;
- a composed Profile witness proving that only a numberless own shirt is announced as `Pick your shirt number`.

These tests do not change production semantics. They prevent a later visual tidy from silently dropping a quick choice, reversing the numberless condition, or leaving controls active during save.

## 390 px visual and copy pass

- [Numberless own Profile, dark, 390 px](../assets/shirt-number-review/numberless-profile-dark-390.png)
- [Account picker, dark, 390 px](../assets/shirt-number-review/picker-dark-390.png)
- [Account picker, light, 390 px](../assets/shirt-number-review/picker-light-390.png)

At 390 × 844, the faint question mark reads as an intentionally missing number without competing with the name; the existing completion prompt remains legible on the shirt. In Account, all six quick-number controls stay on one row, meet the existing minimum touch height, and leave the custom-number field readable in both themes. `Pick your number` is direct, and the explanation accurately names the shirt and lineup uses. Pressing the numberless shirt lands with the picker already visible in the first Account viewport.

Home/away chair identity is not a behavioral axis for this account-local control: it reads and writes only the viewer's own profile, with no match side, squad authority, roster, or opponent projection. The stronger applicable boundary is playing versus organising mode; the composed reachability suite proves the picker is present for playing and absent for organising, then restored when switching back.

The temporary numberless-demo and dependency-resolution seams were restored before validation and are absent from the review diff.

## False-green and mutation evidence

- Removing quick number `23` failed the exact set witness: **1 failed**.
- Reversing the numberless Profile condition failed both composed cases: **2 failed** (missing action when empty; erroneous action when filled).
- Both mutations were applied independently to the authored production paths and restored before validation.
- The faint `?` was visually inspected in the real composed jersey at 390 px; the existing `jerseyFace` rule remains the source of whether an own-shirt completion prompt exists.

## Validation

- Focused picker, Profile composition, profile validation, and playing/organising reachability: **4/4 files, 46/46 tests passed**.
- Mobile typecheck: passed during focused review.
- Repository typecheck: passed across all four workspace packages.
- Collection parity: **324 files**, passed.
- Single full release gate: **324/324 files and 3,343/3,343 tests passed** in 154.92 seconds. It was not rerun.
- `git diff --check`: passed before the final gate.

## Release boundary

The implementation and reviewer tests are JavaScript/TypeScript only. Build 20's native fingerprint remains `0b4273df…`; no native package or app configuration changed. Claude OG may integrate this accepted review branch after the recorded final gate. No author correction round is required.

Next owner: Claude OG — Sol Medium merge seat; integrate the accepted review. Following-stage blocker: publishing any live update remains owner-only.
