# #269 Host-controlled Full time, with a three-hour safety close

Status: submitted for Claude OG review. Author: Codex New. Branch `codex-new/open-ended-matches`, base `e47e87b0` from main.

Creation no longer asks for a match length on web or mobile. New ordinary, squad, competition and mock matches use `OPEN_MATCH_CAP_MIN = 180` as the fallback reservation/safety length, including requests from older clients that still send 90 minutes. The wire/database duration field remains compatible and historical rows are not rewritten during normal creation.

Play stays live until an authorized host, squad owner/manager (the existing `canEndMatch` authority) presses Full time, or the three-hour cap is reached. Manual Full time keeps the existing immutable `ended_at` behavior. A new signed QStash endpoint performs automatic Full time at the cap and records that timestamp even if delivery is late. Retries cannot move a whistle already recorded. Earlier manual Full time wins over later cap delivery. The automatic path is server-only; no match API input can request it.

At creation, reminder scheduling also registers a host-only “Still playing? End the match” warning at kickoff + 2h45 and an automatic-close job at kickoff + 3h. Both use deterministic IDs, the existing verified QStash signature boundary and stale/early/cancelled/ended guards. A warning is claimed under the match row lock and sent once, best effort through `match_calls` preferences. If any creation-time scheduling fails, published jobs are compensated and existing creation compensation applies.

Full time reschedules attendance close to the recorded end + 20 minutes using the existing retryable path. Check-in, lineup grace, attendance, rating/reveal deadlines, result-report windows, Home and public state already consume actual end; the new automatic path supplies the same field. Corrected remaining mock public-rating and result/sharing/transfer paths to use actual Full time. The mock now advances new three-hour matches through live/completed state and records their cap end. New pitch-clash proposals reserve three hours even when an older client sends a shorter duration; historical booked rows retain their stored length.

## Existing upcoming/live matches — owner explicitly requested inclusion

`apps/web/scripts/adopt-open-ended-matches.ts` is an explicit deployment tool, **dry run by default**. It is not invoked by module import or request handling. It selects pending/live rows without an actual whistle, cancellation, completed/settled status, reveal or adjudicated attendance. It includes recent unadjudicated rows still within the new three-hour window, and longer legacy matches still live under their previous schedule. Completed/adjudicated history is excluded.

Apply records the previous duration in events, updates the fallback duration/reveal target, cancels old jobs and installs replacement schedules. An interrupted scheduling attempt remains identifiable and retryable even after the cap passes. Per-attempt suffixes avoid QStash deduplication swallowing jobs whose predecessors were cancelled. Run one rollout instance at a time. Production application was not performed in this task.

From the repository root, with the approved deployment environment loaded:

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/adopt-open-ended-matches.ts
# After reviewing preview and obtaining deployment/data-application approval:
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/adopt-open-ended-matches.ts --apply
```

Deploy the new signed webhook/code before applying replacements, so immediate/past-due cap callbacks have a handler. Preview requires DATABASE_URL; apply also requires QStash configuration and the callback origin/signing keys. `--help` was executed successfully without database access. Keep a deployment backup and preview output. No schema/destructive migration is introduced. Rolling code back after applying the tool requires considering already-replaced schedules; do not simply deploy old timing code and assume original jobs still exist.

## Verification

- Fast gate: **378 files / 3,335 tests passed**. A subsequent final mock rating-window refinement passed **7 targeted files / 90 tests** covering mock lifecycle, host actions, squad settings/results, public deadlines, job parsing and unsigned-webhook refusal.
- Focused real database timing chain: **8 files / 167 tests passed** covering Full time, creation, pitch clashes, results, check-in, reminders, competitions and ratings. After the final rollout-selection/retry refinement, the Full time/rollout file passed again: **10 tests**.
- All four workspace typechecks passed; final web typecheck repeated after rollout refinement. `git diff --check` passed.
- New cases prove live status past 90 minutes, delayed automatic end at the fixed cap, immutable end on retries, host warning once, manual-end precedence, compensation when cap scheduling fails, dry-run preservation, interrupted rollout retry after cap, and completed-history exclusion.
- Browser fixture: actual web CreateMatchForm and actual mobile CreateMatchScreen with real controls/theme, fixture data and platform/router/screen/image adapters. At 393px, both show Full time/three-hour copy and no length field; no browser errors. Inspected captures: `assets/open-ended-matches/create-web-393.png` and `create-mobile-393.png`. These are component-fixture web captures, not native-device acceptance or a full authenticated production walkthrough. Fixture helpers are outside the repo in `../open-ended-preview`.
- An existing Home test used an absolute fake date earlier than its current-date fixture; made the clock relative so its expiry assertion remains meaningful. Updated pitch-clash and reveal tests for the intentional cap semantics rather than leaving 45/90-minute expectations.

No production database changes, actual QStash scheduling, APNs sends, main push, deployment or EAS publication occurred. The final combined tree still needs the merge seat's full release gate and an actual scheduler/device smoke test after approved deployment. App creation-field removal needs an owner-published compatible app update; server timing reaches older clients independently. Native configuration and dependencies are unchanged; compatibility fingerprint remains a measurement for the publish seat, not a claim from this work.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review end-based timing and the rollout preview/apply tool, run the exact integrated release gate, then stage deployment and preview existing-match changes. Approval before the following stage: separate owner confirmation for main push, deployment, production rollout application and any app publication. Feature branch is authorized to push; author stops after pushing.
