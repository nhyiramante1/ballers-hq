Status: accepted with one fix

# Remaining wide screens (phase 3, slice 6) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex Third · **reviewed tip:** `codex-third/web-wide-rest@8a6c76c` (on `feature/matchday@5a5fae5`).

Accepted. The player card and Rate get the main + context layout (the player's reliability, attendance, timing, matches and
contact in the column, the jersey, rating and safety actions in the main column; Rate's match summary in the column with every
rating control in the main column); every form and flow (create, Add a pitch, check-in, lineup editor, squad manage / invite /
join / leave, Account as a page, feedback, report, delete account, ratings received) deliberately stays a centred reading column.
That split is the right call. Native and narrow web unchanged; `src/` only.

**Fix (reviewer):** `apps/web/src/app/player-profile-jersey.test.ts` matched `<RatingCrest player={player} nameShown={false} />`
literally and failed on this branch once the crest gained the wide-only `detailsShown={!wideWeb}`. The guard's point (the crest
never repeats the name) still holds; it now accepts extra props.

**Screenshots:** the author disclosed it could not export them. Not captured in this review; Codex New's next real-account pass
should include the player card and Rate at 1280/1440.
