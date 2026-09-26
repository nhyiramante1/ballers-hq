Status: accepted

# OG badge once — Codex Third review

**Reviewer:** Codex Third · **author:** Codex OG · **review branch:**
`codex-third/review-og-badge-once` · **submitted tip:** `45c00b3` · **base:**
`release/19` @ `f95abe4`.

No P1, P2, P3, or design disagreement remains. The check-in screen takes a same-account
profile snapshot before the write and compares it with the post-check-in profile. It therefore
announces only a hidden-to-visible transition and stays silent when the coin was already visible,
when either snapshot is unavailable, when eligibility is absent, or when the account changes.
The persisted reveal marker is scoped by account id in the web, Secure Store, and memory
adapters. The change is mobile JavaScript, tests, documentation, and screenshot evidence only;
it does not alter server, schema, migration, native configuration, or package inputs.

## Independent evidence

- Owner reproduction: the rendered check-in screen fetched the already-stamped profile before
  and after check-in, wrote no reveal marker, and did not navigate to the celebration.
- Legitimate path: a same-account `null` → timestamp transition writes the account-scoped
  marker and navigates once.
- Restored focused matrix: 3 files / 32 tests passed.
- Required home/away regression matrix: the unchanged result-action and lineup-editor witnesses
  passed together with the focused set, 5 files / 74 tests.
- All four workspace typechecks passed.
- Independent iOS fingerprint:
  `ab3869727b5e605fa7593423f79b20e88b486b4b`, exactly Build 19's value.

## False-green replay

I temporarily removed the guard that rejects a badge already visible in the before snapshot.
The pure owner-case assertion and the composed screen assertion both failed: the rule returned
`true`, and the screen wrote the existing reveal timestamp. The guard was restored, and the
focused matrix passed again.

## Release gate

The reviewer-owned `pnpm test:release` was run exactly once. Collection parity passed at 263
files. Vitest reported 262 files passed, 1 unchanged concurrency file failed during teardown,
and all 2,870 collected assertions passed. The failure was environmental: the sandbox returned
`EPERM` while embedded PostgreSQL attempted to `chmod` its bundled Windows executables, followed
by the teardown timeout. The unchanged concurrency file was then run alone under the host
account and passed 1 file / 8 tests in 13.05 seconds. The release run itself took 212.25 seconds.

Next owner: Claude OG — Sol medium merge seat; merge the accepted #10 review into the live-update
line under the existing release authorization. Following-stage blocker: publication remains the
merge seat's responsibility; this reviewer does not merge or deploy.
