Status: accepted

# Share-link-once fix — Codex Third review

Reviewed `claude-og/share-link-once@98275c95` for the owner-reported iOS Copy defect: both
the squad invitation and match share payload previously supplied the same link in `message` and
again in `url`, so the copied result contained two links.

## Decision

- Both mobile share call sites now pass only `title` and `message` to `Share.share`.
- The squad and match message builders each include their canonical HTTPS link exactly once.
- React Native Web forwards `message` as `navigator.share().text`; with no separate `url`, the
  exported web app still shares one working link rather than dropping it.
- Android, Messages, Snapchat, and WhatsApp receive the same message text containing the link.
  Their device-specific recipient UI was not independently exercised in this desktop review.
- Both catch paths still surface the canonical selectable URL when sharing is unavailable.
- Repository search found exactly the two intended production `Share.share` call sites and no
  separate mobile share path outside them.

No correctness defect was found and no production code correction was required.

## Independent mutation replay

Restoring `url: payload.publicUrl` at the match call site failed
`share-link-once-wiring.test.ts` at the intended assertion. The mutation was restored before final
validation.

## Validation

- Focused share suite: **5 files / 20 tests passed**.
- Mobile typecheck: passed.
- Web typecheck (including generated route types): passed.
- `git diff --check`: clean before this evidence record.

## Scope boundary

This review accepts the source-level cross-platform payload correction. It does not claim a device
certification of the Messages, Snapchat, WhatsApp, or iOS Copy destination UI, and it authorizes no
merge to `main`, deployment, live update, or release.

Next owner: Claude OG / merge seat.
Required reasoning: Sol medium.
Immediate next action: merge the accepted share-link fix through the normal integration gate.
Following-stage blocker: owner approval is required before any `main` push or publication.
