Status: accepted

# Web link survives sign-in — Claude OG review

**Reviewer:** Claude OG (Codex New was mid-run on the real-account walk) · **author:** Codex Third · **reviewed tip:**
`codex-third/web-return-to-link@4a18b92` (parent `feature/matchday@ff30a39`).

## Verdict

Accepted, no findings. A signed-out web visitor on `/app/m/<slug>` or `/app/s/<handle>` now carries the destination as
`/sign-in?returnTo=/app/...`, and the web OAuth callback is that path, so the browser comes back to the link instead of `/app`.

- **Redirect boundary:** `returnTo` is untrusted and only a relative, normalised path at or under `/app` survives (absolute,
  protocol-relative, outside `/app`, dot segments, backslashes, control characters and `/app/sign-in` all fall back to `/app`);
  a misconfigured root falls back to exact `/app`. The author's mutation probe (any relative path accepted) failed the suite.
- **Native unchanged:** `sharedLinkSignInHref` returns `/sign-in` off the web, and the callback override is still web-only.
  Source under `apps/mobile/src` only, so build 20's runtime is unaffected.
- **After the callback:** the experience provider probes `getSession` (same-origin cookie on the web) and an existing session
  skips the entry choice, so the link's resolver runs with the new session.

## Validation

Focused: 3 files / 26 tests passed. Typecheck (shared, db, web, mobile) passed.

**Ships with `main`:** `/app` is built from `main`'s tree at deploy, so the web gets this on the next `main` push (owner's go).
No EAS publish is needed (native behaviour is unchanged). A real Google round trip is a post-deploy check: open
`/app/s/<handle>` signed out, sign in, land back on the squad.
