Status: accepted

# Wide Squad tab (phase 3, slice 3) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex OG · **reviewed tip:** `codex-og/web-wide-squad@d4ad437` (on `feature/matchday@5bf5f12`).

Accepted, no findings. At ≥ 1024 px on the web the Squad tab keeps Overview / Members (with the member search) in the main column
and moves the next match, Invite, Manage and the reliability summary into the context column; Invite, Manage and the next match
have one owner at each width (the mutation that removed the `!wideWeb` guard failed `squad-tab-actions`). Slice 1's note is
resolved: Home's squad card passes `squadId`, `resolveSelectedSquad` puts a still-joined requested squad first (a stale id is
ignored), the request is written to the store, and choosing another squad clears the route parameter so later refreshes keep the
new choice. Native and narrow web unchanged; `src/` only.

Focused: 5 files / 28 tests passed; mobile typecheck. Screenshots supplied (1280 light/dark, 1440, narrow).
