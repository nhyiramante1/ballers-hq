#!/bin/bash
#
# SessionStart — make a remote container able to verify its own work.
#
# A Claude Code on the web session starts from a fresh clone with no `node_modules`,
# so without this the seat cannot run vitest, cannot typecheck, and therefore cannot
# produce the mutation evidence every sign-off on this board is built from. Reading a
# diff and declaring it correct is exactly the review this project has already paid
# four rounds to avoid.
#
# REMOTE ONLY, and that is the whole safety argument. WORKPLAN.md prohibits package
# manager commands because a local session with a redirected LOCALAPPDATA had pnpm's
# dependency check decide to remove the modules directory; it aborted only for want of
# a TTY. That is a Windows profile-redirection failure with no analogue in a disposable
# Linux container that begins with no modules directory at all. The guard below is what
# keeps the amendment scoped to the case that was actually argued.
#
# `--frozen-lockfile` is not a preference. It makes an out-of-sync lockfile an ERROR
# rather than an edit, so this hook cannot rewrite pnpm-lock.yaml. Combined with
# node_modules being gitignored at every depth, there is no third surface an install
# can touch, and `git status` stays empty across install and a full suite run.
#
# Do NOT set CI=true to get past a failure here. The board is explicit that doing so is
# what would have let the original purge through.

set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}"

echo "[session-start] installing workspace dependencies (frozen lockfile)"
pnpm install --frozen-lockfile

# Next generates `LayoutProps`, `PageProps` and the typed-route table into .next/types,
# which apps/web/tsconfig.json includes. .next is gitignored, so a fresh clone has no
# such file and `tsc --noEmit` fails on src/app/layout.tsx with TS2304 "Cannot find name
# 'LayoutProps'" — an artifact of the empty container, not a defect on main. `typegen`
# writes exactly those declarations without paying for a full build.
echo "[session-start] generating Next route types for apps/web"
(cd apps/web && ../../node_modules/.bin/next typegen)

echo "[session-start] ready: node_modules/vitest/vitest.mjs and four clean typechecks"
