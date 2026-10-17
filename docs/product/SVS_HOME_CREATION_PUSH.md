# #261 Home announcement for a called squad match

Status: submitted. Author Codex New. Branch `codex-new/svs-home-creation-push`, based on `origin/main d5297952`. The #256 P1 prerequisite was fixed and pushed first as `4152585e`: two-side mobile RSVP choice now requires opponent acceptance; pending/declined/missing response cases and pending home RSVP are covered (45 focused tests and mobile TypeScript passed). The integration seat owns the separate dialog mounting P2.

`createSquadMatch` now reuses `notifyMatchCreated` after creation commits and reminder scheduling succeeds:

- An ordinary squad call announces to home members immediately, while the opponent is pending and home RSVPs are already valid.
- A neutral organizer draft sends no member announcement. #259's acceptance notification announces it when both squads accept.
- The carried-acceptance competition-fixture branch of `createSquadMatch` is already published, so it also sends the home announcement at creation.

The existing helper selects only home membership, excludes the creator, uses `match_calls` and the match slug, and handles lookup/delivery errors best effort. The existing away-controller invitation remains in place; away-only ordinary members receive no premature creation announcement. Overlapping members are home members, so they receive one home announcement; #259 excludes them from ordinary acceptance traffic. No new notifier or delivery implementation was added.

## Verification

- **3 focused database files / 88 tests passed**, 16.68 seconds: `pnpm exec vitest run --project=database apps/web/src/server/push/match-events.database.test.ts apps/web/src/server/match/create.database.test.ts apps/web/src/server/competition/service.database.test.ts`.
- Real disposable database tests observe the transaction settled before the sender runs, verify home/overlap vs creator/away-only audiences and match_calls/master preferences, draft silence, carried-acceptance fixture delivery, no send when scheduling fails and compensating deletion runs, and durable creation when APNs fails.
- Web TypeScript and route generation passed. `git diff --check` passed.
- No UI/app/contract/schema/native/dependency change, real push, production-data check, main push or deployment. No EAS update/fingerprint applies to this server-only change. Runtime device delivery remains to be checked after deployment by the owner.

## Scope boundary found during inspection

The separate `competition/service.ts` bulk round scheduler calls `insertCompetitionFixture` directly and does not pass through either changed `createSquadMatch` branch. Its member-announcement gap remains unchanged and is flagged for separate scope. This card covers the two creation paths explicitly named in its instructions; it does not claim every possible competition-creation entry point now notifies members. There is also still no acceptance-status push back to home controllers, as already flagged on #259.

This work reused Codex New's clean server worktree at `C:/Users/nhyir/Documents/Codex/2026-10-03/want-to-setup-device-flow-for/svs-away-push` by switching to the new branch; the pushed #259 tip remains preserved on its own branch. Package links and dependencies belong to this worktree and were not repointed.

Next owner: Claude New, high reasoning. Immediate next action: review and integrate this branch with accepted #259 and corrected #256, retain reviewer-owned P2, then run the exact-tree merge gate. Only main push and Vercel deployment need separate owner confirmation; the feature branch is authorized to push.
