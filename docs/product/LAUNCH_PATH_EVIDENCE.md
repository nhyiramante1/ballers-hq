Status: submitted

# Build 19 launch-path evidence

Branch `codex-third/launch-path`, based on `origin/release/19@82885f8`. This is the requested
Sol high pass. It changes JavaScript only; it does not publish an EAS update, deploy a server,
touch a migration, or change the native runtime boundary.

## Diagnosis and correction

The 1.5-second grace was the recurrence. On the release implementation a controlled 3-second
signed-in probe uncovered the entry choices while the probe was still live. A 50 ms web-demo
series recorded `Opening Calvin Ballers…` through frame 27 and `How do you want to enter?` from
frame 28. Tapping Sign in at that point settled the reducer, so the valid late answer was dropped.

The corrected launch reads only a synchronous stored-cookie hint; that hint never authenticates
anybody. When a stored cookie exists, the grace cannot expose signed-out choices. `Opening…`
stays up until the probe answers. If all finite retries are indeterminate, the screen says the
server cannot be reached and offers Try again. An affirmative signed-out answer still reaches the
normal choices. A fresh visitor with no stored cookie keeps the existing capped-grace behavior.

Sign in and Browse as guest deliberately differ while a probe is live. Browse closes the cycle,
so a late account answer cannot pull a visitor out of the demo. Sign in keeps the probe live; if it
finds the stored session, the provider enters the app instead of leaving the person on `/sign-in`.

The formation flash had a second independent route: before mode resolution, `_layout.tsx` mounted
`MatchApiProvider` under the cover with the guest mock selected. It now mounts no product route
tree at all until the mode is `real` or `guest`. There is therefore no demo lineup beneath the
cover for a restored real-account formation route to reveal.

The SecureStore comment was also wrong: updating an item does not rewrite its Keychain
accessibility. The adapter now deletes then writes non-empty values with `AFTER_FIRST_UNLOCK`.
Better Auth's sign-out value (`{}` for the cookie jar) remains deleted. Non-cookie Better Auth
metadata is rewritten rather than mistaken for an empty cookie jar. A locked-keychain read is
treated as unknown-and-worth-waiting-for, never as proof of sign-out.

## Frame evidence

All three series sampled the rendered web-demo text every 50 ms with a controlled auth answer;
the temporary probe controls were removed before verification.

| Launch | Samples | Result |
| --- | ---: | --- |
| Release behavior, stored cookie, signed-in answer at 3 s | 56 | choices first appeared at frame 28 while the probe was pending |
| Corrected behavior, stored cookie, signed-in answer at 3 s | 56 | only `Opening…`, then the real app; zero choice frames |
| Corrected behavior, fast signed-in answer | 16 | `Opening…`, then the real app; zero choice frames |
| Corrected behavior, fresh visitor, signed-out answer | 16 | one opening frame, then 15 choice frames |

## Lifecycle audit

- Explicit sign-out awaits the server/plugin response; the empty cookie jar now deletes native
  storage, then the existing exit clears account history and returns to choices.
- Account deletion still attempts client sign-out, clears history, and returns to choices even if
  that final network formality fails, because the server transaction already removed the account.
- Browse as guest during a live launch probe settles the cycle and ignores its late answer.
- A 401 mid-session still verifies with `getSession`; only an affirmative signed-out answer clears
  real mode. Signed-in and indeterminate answers preserve the active account.

## Regression and mutation evidence

Restored focused result: 4 files / 63 tests passed, plus mobile typecheck.

| Deliberate mutation | Intended failure |
| --- | --- |
| let grace uncover despite a stored session | 1/41 reducer tests failed |
| let exhausted stored-session retries expose choices | 1/41 reducer tests failed |
| settle the cycle when Sign in is tapped during a live probe | 1/41 reducer tests failed |
| mount the product tree while mode is unresolved | 1/12 entry tests failed |
| omit the SecureStore delete-before-write | 3/8 auth-storage tests failed |

Each mutation was isolated and restored. The final post-mutation mobile typecheck and focused
63-test set passed. The release gate was intentionally run once, per the board, before the final
isolated mutation replay; restoration was then checked by the focused suite and `git diff --check`
rather than spending a second release run on byte-for-byte reversions.

## Gate

- Workspace typecheck: all four scoped projects passed.
- Collection parity: 257 files.
- Release gate: 257/257 files and 2,839/2,839 tests passed in 144.46 seconds.
- Home/away chair check: lineup-view toggle and matchup strip, 2/2 files and 10/10 tests passed.
- iOS runtime fingerprint from `apps/mobile`:
  `ab3869727b5e605fa7593423f79b20e88b486b4b` — exactly Build 19.
- No publish, deployment, build, migration, production write, or `main` edit was performed.
