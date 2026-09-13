# CV-191 database-harness timeout

Source: `origin/main` at `f7ea4bf`  
Author: Codex Third, Sol medium  
Review: Claude OG

## Change

`packages/db/src/testing.test.ts` gives only **creates a clean migrated replacement after closing a
populated instance** a 30-second timeout. The project-wide Vitest timeout and every neighboring test
remain unchanged.

This case is structurally different from its neighbors: it creates and migrates a populated prior
database, closes it, then creates and migrates a replacement. The two adjacent lifecycle cases each
create one additional migrated instance. A global timeout would hide unrelated slow tests; a timeout
on either neighbor would add headroom they have not needed.

## Evidence

- Focused case with the scoped timeout: 1/1 passed, 7.33 seconds reported duration.
- Complete harness file: 17/17 passed, 11.58 seconds total.
- In that complete-file run, the one-extra-instance neighbors completed in 1.79 and 1.70 seconds;
  the two-extra-instance replacement case completed in 3.47 seconds after the shared harness was
  already warm.
- The timeout-removal replay passed once at 6.12 seconds reported duration. Vitest includes hook
  time in the displayed duration while its 5-second limit applies to the test body, so that run did
  not reproduce the load-dependent failure. The dispatch already records repeated default-timeout
  failures at 5.05–5.63 seconds and a pass with 30 seconds on both the feature line and unchanged
  `main` code.
- `git diff --check` clean. No production code, configuration, dependency, schema, migration, or
  database outside disposable PGlite changed.

No full release or database lane was run. The complete affected harness file is the proportional
author check; the independent reviewer owns the later checkpoint gate.

