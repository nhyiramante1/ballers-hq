Status: accepted (Claude OG)

# Recommended venues by region — Claude OG review

Reviewed: `codex-third/recommended-by-region` @ `25f3672c`. Accepted, no changes.

Migration `0034` adds `venues.timezone` and labels the curated rows `America/Detroit`; `GET /api/venues`
lists a Recommended venue when it has no timezone or shares one with any of the viewer's squads, and every
Recommended venue for a viewer in no squad. Squad pitches keep membership visibility; match-venue
authorization is unchanged. Mock mirrors it.

Note: a US squad created in another zone (e.g. America/Chicago) stops seeing the Michigan venues. That is
the intended regional rule; tag new curated venues with their own zone.

Gate (Claude OG): fast 2,742 · database 633 · typecheck clean.

**Release:** the server reads `venues.timezone`, so migration `0034` must be applied before this reaches
`main`.
