Status: accepted with fixes

# Shirt name size — Codex New post-merge review

## Scope and verdict

- Build 20 feature commit: `feature/matchday` at `7350b585`
- Build 19 twin: `release/19` at `df79d1cc`
- Review branch: `codex-new/review-jersey-name`
- Verdict: accepted with one reviewer-owned P2 correction and stronger boundary evidence. No P1, product disagreement, schema, migration, native, dependency, production, build, or deployment change.

The two shipped-line commits have the same stable patch id, `b657a1df…`: both remove iOS `adjustsFontSizeToFit`, compute an explicit font size from the trimmed name length, keep names of nine characters or fewer at the intended full size, shrink the middle range, and retain the existing 82% floor plus ellipsis for long names.

## Reviewer fix

The explicit font size could exceed `ThemedText`'s fixed 24 px default line height on wider screens. At the 520 px content cap, a full-size name is about 29 px high, so the new fix could clip the top or bottom of the six-letter name it was meant to restore. The review computes the name size once and scales its line height with it (`1.15em`). This preserves the intended glyph box at 390 px and at the content cap without changing the shirt geometry or public component interface.

The test boundary now proves nine characters remain full size while ten characters enter the computed shrink range. That closes the prior false-green where any implementation that returned full size for every non-short name still satisfied the broad assertions until the long-name floor.

## Visual evidence

- [Raquel, dark, 390 px](../assets/jersey-name-review/raquel-dark-390.png)
- [Raquel, light, 390 px](../assets/jersey-name-review/raquel-light-390.png)
- [Raquel, dark, 520 px](../assets/jersey-name-review/raquel-dark-520.png)
- [Raquel, light, 520 px](../assets/jersey-name-review/raquel-light-520.png)

The owner-reported six-letter case renders at full size, centred and unclipped in both treatments at phone width and at the capped wide layout. The number, signature, card below, and dark floating/light framed composition retain their spacing. The preview used the guest player's own chair with nickname `Raquel`; `JerseyCard` uses the same name-size path for another player's chair, with `isOwn` affecting prompts only. The temporary Metro route-root accommodation and browser script were removed before validation.

## Mutation evidence

Replacing the sizing function with an unconditional full-size result failed the ten-character boundary (`expected 6.5` versus approximately `6.389`): **1 failed, 12 passed**. The mutation was restored before clean validation.

## Validation

- Focused jersey and adjacent profile-card tests: **2/2 files, 14/14 tests passed**.
- Mobile typecheck: passed.
- Collection parity: **316 files**, passed.
- Single reviewer release run: **315/316 files and all 3,299 tests passed** in 131.14 seconds; the concurrency suite then failed while removing its temporary PostgreSQL directory (`EBUSY`). This mobile-only change does not reach that harness. Per the one-run rule, the full suite was not rerun.
- Isolated teardown follow-up: the same concurrency file passed **1/1 file, 8/8 tests**, including cleanup, in 8.97 seconds.
- `git diff --check`: run before publication.

## Integration boundary

This remains JavaScript-only. Build 20's fingerprint remains `0b4273df…`; the Build 19 twin remains `ab386972…`. Claude OG may merge the reviewer correction into `feature/matchday` and apply the same small correction to `release/19` as the already-required follow-up. No author correction round is required.
