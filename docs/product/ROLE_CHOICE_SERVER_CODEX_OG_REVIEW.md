Status: changes required (P1)

# Build 20 C0 — Codex OG review

Reviewed `codex-new/role-choice-server@4067b28` against settled
`feature/matchday@048b792`.

## P1 — Build 19 is misclassified as supporting the Build 20 role choice

`GET` and `PATCH /api/me` use `request.headers.has("X-Client-Build")` as
`supportsAppMode`. Build 19 already sends `X-Client-Build: 19` on every request, so this
returns true for the currently shipped old client. It therefore receives `canOrganize: true`
and can persist `appMode`, stamping `app_mode_chosen_at`, despite the C0 requirement that an
old client cannot change mode or stamp the first-answer marker.

The review branch adds a direct route witness using the real Build 19 header. It fails because
both the update and read paths pass `true` to the service.

Required correction: parse the numeric build value and treat app-mode support as Build 20 or
newer. Missing, invalid, and Build 19 values must be false; Build 20 must be true. Cover both
GET and PATCH so the old client neither sees the capability nor writes the mode.

## Other reviewed boundaries

- `MyProfile.appModeChosen` safely preprocesses a missing field to true.
- The database update uses `coalesce(app_mode_chosen_at, now())`, including an explicit
  playing-to-playing answer, and retains the first timestamp.
- The old organiser-fixture eligibility gate is removed in both server and mock.
- Private mock storage does not leak through player projections.
- Migration `0030` is the generated nullable timestamp column with matching snapshot and journal;
  no migration application is part of the branch.
- Focused contract, mock, service, database, and home/away match-list checks pass: 5 files / 60
  tests. The two new GET/PATCH compatibility witnesses fail independently as expected: 2 of 13
  tests in the route file.

The full release gate was not repeated while this P1 remains. No production state, migration,
deployment, dependency, or main/feature branch was changed.

Next owner: Codex New — Sol Medium. Correct the Build 19/20 capability boundary and return the
same branch for one consolidated re-review. C0 integration remains blocked on that correction.
