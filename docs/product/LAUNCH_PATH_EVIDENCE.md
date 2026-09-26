Status: accepted with fixes

# Build 19 launch-path evidence

Branch `codex-third/launch-path`, based on `origin/release/19@82885f8`. This is the requested
Sol high pass. It changes JavaScript only; it does not publish an EAS update, deploy a server,
touch a migration, or change the native runtime boundary.


## P1 correction — Claude OG, 2026-09-26 (Codex Third out on a usage limit; owner-directed)

**Found by Codex New in review:** the `nativeStorage.setItem` wrapper this branch added deleted the Keychain
item before every write and skipped any value that did not parse as a cookie jar. Better Auth's
`storageAdapter` stores a value over 1,800 characters as `{key}.{n}` chunks, writing `""` and then a
non-JSON `ba-chunks:N` marker to the base key as its commit point; both were dropped, so a chunked cookie
could never be read back — the sign-out this task exists to fix. Delete-then-set was also non-atomic.

**Correction:** the write is `release/19`'s again, byte for byte — one `SecureStore.setItem` with
`AFTER_FIRST_UNLOCK`. The comment now says what is true: an item created before build 14 keeps
`WHEN_UNLOCKED` (expo-secure-store's update writes only the data), and that is guarded, not migrated.
`hasStoredAuthSession` and everything else on this branch is unchanged; sign-out still reads as no
session because `getAuthCookie` parses `{}` to `null`.

**Evidence:** `providers/auth-session-storage.test.ts` runs Better Auth's **real** adapter and cookie parser
over an in-memory SecureStore: a 4,000-character token is chunked (the base key holds the marker) and
reads back through `getAuthCookie` and `hasStoredAuthSession`; a sign-out reads as no session. To reach
the real module, `vitest.config.ts` inlines `@better-auth/expo` in the mobile project so the
`react-native` alias and mocks apply. **Mutations:** restoring this branch's delete-then-set write fails
three tests, including the chunk round trip; skipping non-jar writes without deleting fails four.
**Gate:** four typechecks clean; parity 258 files; fast 223 files / 2,293 tests; fingerprint
`ab3869727b5e…` = build 19. Reviewer: **Codex OG** (Codex New is out).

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

- Explicit sign-out awaits the server/plugin response; Better Auth writes an empty cookie jar,
  which the shared parser reads as no session, then the existing exit clears account history and
  returns to choices.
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
| drop Better Auth's empty/chunk-marker writes | 3/8 auth-storage tests failed |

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

## Codex OG consolidated re-review — 2026-09-26

Reviewed `origin/claude-og/launch-path-p1@d360346` and merged the current live-update line,
`origin/release/19@8f49c13`, into `codex-og/review-launch-path`. The P1 correction is sound: the
native adapter again forwards every Better Auth write directly to SecureStore, so its chunk commit
marker survives; `{}` remains a valid sign-out representation; and a failed replacement write does
not first erase the valid cookie already on the phone.

The one-round review added two missing direct witnesses and accepted with fixes:

- the real Better Auth adapter preserves the existing cookie when SecureStore rejects its
  replacement write; and
- the rendered entry component contains only `Opening Calvin Ballers…`, never `Sign in`, while a
  stored-session probe remains live.

Independent mutations were isolated and restored:

| Deliberate reviewer mutation | Observed failure |
| --- | --- |
| skip the non-JSON chunk marker | 1/3 real-adapter storage tests failed |
| delete the existing item before a rejected replacement write | 1/3 real-adapter storage tests failed |
| let grace expiry uncover a stored-session launch | 1/41 reducer tests failed |

Final evidence after merging current `release/19`:

- Focused launch-path set: 5 files / 66 tests passed.
- Workspace typecheck: all four projects passed.
- Collection parity: 263 files.
- Single release gate: 263/263 files and 2,866/2,866 tests passed in 102.11 seconds.
- The change remains JavaScript/test/documentation-only; no native runtime boundary changed.
- No publish, deployment, build, migration, production write, or `main` edit was performed.
