Status: submitted

# Feedback box — server evidence

This Sol Medium implementation follows the queued Codex New dispatch on `origin/main` `d505fc3`.
It is server-side only: Claude OG owns the Account screen. No migration or generated database
artifact was written; the merge seat owns generation for the named table below. No build,
deployment, production database, feature/main merge, or publication was performed.

## Implemented boundary

- Named the additive table **`feedback_submissions`** with a generated id, nullable signed-in
  author, moderated text, app version, platform, arrival time, and private pacing fields.
- Added `POST /api/feedback`. The input accepts 1–2,000 trimmed characters, a bounded app-version
  string, and `ios | android | web`. Identity and pacing fields are server-owned and stripped from
  client input. The response exposes only the id and arrival time.
- Signed-in submissions retain the active account id. Signed-out submissions remain anonymous.
  Rate-limit identity is an HMAC of the account id or Vercel's anti-spoofed client-address header;
  the raw network address is not stored in the feedback row.
- Reused the same free-text moderation gate as match notes. Rejected language is never inserted.
- Enforced one accepted submission per identity in a rolling twenty minutes. A pre-write lookup
  gives the ordinary rolling-window behavior; a unique `(rate_limit_key, rate_limit_bucket)` index
  closes concurrent insert races and maps them to the existing `rate_limited` API response.
- Updated the privacy policy to disclose feedback content/context, signed-in attribution, the
  one-way pacing token, product-improvement use, and retention.

## Correctness evidence

- Contract tests prove trimming/bounds/platform validation, removal of forged identity fields, the
  route, and the narrow receipt.
- Route tests prove signed-out and signed-in paths, private pacing-key derivation, and refusal before
  service invocation for malformed input.
- Identity tests prove an account remains one pacing identity across addresses, proxy chains map to
  the Vercel-provided client address, and neither account ids nor raw addresses appear in keys.
- Disposable PGlite tests create the named branch-only table after real migrations. They prove
  home-chair, away-chair, and anonymous persistence; moderation refusal; rolling-window isolation;
  expiry; and one-write/one-`rate_limited` behavior for concurrent same-bucket submissions.
- The frozen Build 18 wire guard stays green because the new contract and route are additive.

## Validation

| Check | Result |
|---|---:|
| Focused feedback contract, identity, route, and PGlite suites | 4 files / 12 tests passed |
| Frozen Build 18 wire + existing free-text moderation | 2 files / 40 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | Exact, 257 files |
| Final-tree `pnpm test:release` | 257 files / 2,811 tests passed in 293.13 s |
| `git diff --check` | Clean |

The first typecheck attempt found only that the borrowed no-install dependency shell predated the
already-integrated `expo-updates` package. Validation then used an existing post-EAS dependency
shell, with workspace package links pointed back to this checkout; no install or lockfile edit was
performed. The first focused database run exposed PGlite's one-command prepared-statement rule;
the test-only DDL was split without changing product behavior. The second exposed Drizzle's wrapped
`23505`; production handling now follows the nested cause and the concurrency witness passes.
The first full gate passed 257 files / 2,811 tests in 297.63 s. A final static pass then added the
database platform check and narrowed `23505` handling to the named pacing index; its focused test
and typecheck passed, and the final-tree full result above is the second recorded gate.

Next owner: independent reviewer designated by Claude OG. Required reasoning: Sol Medium under the
active protocol. Immediate next action: review storage/privacy, anonymous identity derivation,
moderation, concurrency-safe pacing, and route/contract behavior. Following-stage blocker: review,
merge-seat migration generation, and the assembled feature gate before integration; Claude OG's
Account screen is a separate owned slice.
