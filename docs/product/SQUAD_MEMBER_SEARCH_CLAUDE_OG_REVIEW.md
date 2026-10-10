Status: accepted

# Squad member search — Claude OG review

**Reviewer:** Claude OG · **author:** Codex OG · **reviewed tip:** `codex-og/squad-member-search@494a1c8` (on
`feature/matchday@c346288`).

Accepted, no findings. The Members view gets a search field that filters the already-loaded roster on the device (no API change):
display name, trimmed, case- and accent-insensitive (`NFKD` + combining marks removed, fixed `en-US` casing so native and web
agree); a Clear control while there is a query; "No members match "<query>"" when nothing matches; the summary keeps the full
squad count; the field is hidden while switching squads or when the roster is empty; switching squads clears the query. Blocked
players filter like anyone else and keep their marking.

The handle search is built but off, deliberately: `PlayerRow` does not show the handle, and a row matched by hidden text would
not explain itself. Right call.

`src/` only, so build 20's runtime is unchanged. Focused: 2 files / 7 tests; mobile typecheck. Not supplied: the screenshots the
brief asked for (light/dark, a query, no match, cleared); the owner sees it on the phone after the publish.
