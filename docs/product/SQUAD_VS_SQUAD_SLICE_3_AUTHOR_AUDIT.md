# Slice 3 author audit — ready for final independent High review

## Finished author submission: fixed-side Slice 2+3, not the settings implementation

Owner authorized High after checkpoint `1319963`. No takeover was found: that remained the
remote author tip; newly advanced work was the separate settings design acceptance and
Claude OG / Third's CV-184 work. Settled feature base remains `288d6c6`; newer main changes
are board documentation, not a replacement Slice 3 implementation. **This is now author-ready
for one consolidated independent High review.** Author readiness is not acceptance or merge permission.

### Corrections and reachable boundaries

The reproduced first-lock case is green, active, and unfiltered. The mock's shared squad
write path now recalculates pre-kickoff assurance from verified confirmations, the accepted
opponent, both participating sides and claimed required roles. A first lock or at-risk recovery
converts conditionals, preserves the original lock stamp, and generates the fixed-side lineup
once. Acceptance delegates to that same path instead of its separate partial transition.
Ordinary-match lock behavior is not changed; the squad transition does not run at/after kickoff
or for draft/cancelled/finished statuses. Existing provisional refresh remains in place.

The threshold case now also crosses below and above seven through an eligible home player's
RSVP, with the recovery clock five minutes later. It proves withdrawal does not regenerate,
recovery advances exactly one revision, the original lock stamp survives, each side owns its
players and unique positions, keeper preferences are respected, and the input seed is unchanged.
Switching mock actor uses the prior returned locked detail in a fresh mock instance; server
writes continue against the same real database. This is not a multi-process race experiment.

A second clean-source reproducer exposed mock check-in accepting an account-linked,
unverified `web_guest`. It failed 1/1 through unexpected success before correction.
Mock check-in now uses the server's existing verified-confirmation predicate before admission.
The new case retains a real pending row, refuses check-in, proves no rating or check-in was
stored, approves through the proper controller, then succeeds through check-in and same-side
rating. This represents the account-linked pending state; it does **not** execute the claim
service or assert that every claim partition is covered. Ordinary/server rating refusal codes
for a rater without check-in remain different (`forbidden` mock / `rsvp_closed` server): both
are asserted explicitly, not normalized away or claimed identical. Changing that pre-existing
rating code convention is outside this correction. No new verification rule is added to ratings.

### Completed nine-domain evidence map

Historical evidence below is retained with its original checkpoint and result; this map supersedes
the old remaining-work lists. It is bounded rule/input evidence, not exhaustive API coverage.

| Domain | Surviving boundary and caller evidence | Observed mutation evidence |
|---|---|---|
| Pending public ingress | Omission selects home; away/unrelated choices leave no row | Medium forwarding/persistence probes, plus earlier side-resolver partitions |
| Accepted / declined / conversion | Home/away controls, unrelated/omission refusal, declined closure; conversion has exact home survivors and null sides | Medium public partitions; High server/mock away deletion and home normalization |
| Controller inference and guest decisions | Single/dual omission, both-side dual decisions, other-side refusal; get/slug/list pending visibility/count | Medium inference/approval/rejection/persistence; High side-filter probes |
| Pending exclusion / approval | Pending does not count or receive a team; lock prerequisite controls; no unapproved check-in or rating; approval opens the valid path | Shared confirmed predicate; server/mock eligible-lineup and check-in probes; exact approval-side probes |
| Persisted RSVP / played rating side | Membership moves do not move a confirmed or withdrawn row; out re-entry revalidates; checked-in opponent refuses | Medium membership/explicit-conflict probes; server/mock played-side rating guards replayed on aligned base |
| Host actor / nominee | Home controller acts on actual host, actor stays unchanged/absent; eligible home nominee, active membership, audit and timing | High 14-probe actor matrix and four individually restored nominee probes below |
| Fixed / uneven / automatic / provisional lineup | Independent 4/3 sides, exact positions and revision; first lock and recovery, unchanged original stamp; provisional approval refresh | High global-rebalance / position / generation / history / recovery probes; earlier two provisional composition probes |
| Guest push composition | Exact home/away/ordinary recipients, opt-out/dedup/copy; real service dispatch after commit; transport rejection retains pending row | Earlier host-only recipient mutation; Medium selected argument and pre-commit dispatch probes |
| Accepted Slice 2 inheritance | `8cea63b` and `8049bb4` are ancestors; availability, response timing, degraded list exception, explicit ordinary attendance nulls retained | Existing accepted review/probe records; active/refusal controls and attendance included in current focused replay |

No test deletion, assertion consolidation, lane/collection change or runner change is introduced.
The settings amendment `1f63fa7` is independently accepted by Third `58bc7e0`, but side thresholds,
sharing/redaction, preferences and their required persistence changes are a **following batch**.
This submission preserves the existing implemented global threshold plus each-side presence floor;
it does not claim to implement the newly accepted per-side threshold contract.

### Individually observed High probes

Every run used the existing parity database suite, the local-source config and the named filter.
Each mutation ran alone. This phase has **23 runs / 22 distinct mutations**, including one exact
restoration replay of the mock check-in probe. All runs exit 1 with the observed outcomes below.

| Mutation | Named witness | Observed failure |
|---|---|---|
| Omit mock first-lock generation | Threshold guest | 1 exact assignment mismatch |
| Omit server automatic generation call | Threshold guest | 1 exact assignment mismatch |
| Rewrite mock lock stamp on recovery | Threshold guest | 1: 18:05 replaces original 18:00 |
| Drop server position preferences | Threshold guest | 1 exact position mismatch |
| Drop mock position preferences | Threshold guest | 1 exact position mismatch |
| Remove mock opponent acceptance prerequisite | Approval prerequisite controls | 1 pending opponent locks |
| Remove mock away verified-player floor | Same controls | 1 missing-away case locks |
| Remove mock required-role prerequisite | Same controls | 1 unclaimed required role locks |
| Remove mock verified check-in guard (and replay) | Claimed pending guest | Each run 1 unexpected success |
| Remove server verified check-in guard | Same guest case | 1 unexpected success |
| Omit server away-row conversion cleanup | Declined conversion | 1 exact survivor mismatch: six instead of three |
| Omit mock away-row conversion cleanup | Declined conversion | 1 exact survivor mismatch |
| Omit server home-row side normalization | Declined conversion | 1 non-null survivor side |
| Omit mock home-row side normalization | Declined conversion | 1 non-null survivor side |
| Admit other-side pending rows in server read | Pending guest visibility | 1 hidden home guest appears |
| Admit other-side pending rows in mock read | Same visibility case | 1 hidden home guest appears |
| Drop verification from shared confirmed predicate | Generated lineup / threshold | 2: pending team becomes A, confirmed seven instead of six |
| Admit pending rows into mock eligible lineup | Generated lineup | 1 stack overflow through stale provisional refresh (not an assertion-level result) |
| Admit pending rows into server generation input | Generated lineup | 1 `lineup_conflict` from complete-assignment validation |
| Substitute server global balance for fixed sides | Threshold / uneven provisional | 2 exact assignment mismatches |
| Substitute mock global balance for fixed sides | Same two cases | 2: assignment mismatch and fixed-side validation refusal |
| Suppress mock regeneration when recovering an old lock | Threshold guest | 1 revision stays one instead of two |

The first broad replay exposed a **probe restoration mistake**, not an accepted implementation
result: restoring a repeated one-line guard placed it in RSVP instead of check-in. It produced
2 failures / 390 passes across 20 selected files. The erroneous placement was removed, the guard
restored to check-in with unique context, and its probe replayed. The later six probes and final
three composition probes check whole-file `git hash-object` equality before/after restoration;
all nine hashes match. Final diff confirms server probe files and shared confirmation source are
unchanged. The corrected six-file replay passes 150/150; no earlier failing replay is hidden.

### Current validation and review handoff

Clean final cohesive replay: **21 files / 413 tests pass**, no filtered or skipped reproducer.
Selected files: parity; host; RSVP pure/database; push database; mock index/lineup/host-actions/
guest-tap-in/rating; squad contract; shared match-rules; unchanged Build 18 wire; server lineup
database; match creation database; check-in pure/database; rating pure/database/shared; attendance.
Web and shared scoped typechecks and contribution-only diff hygiene pass. Node/Vitest remain
the existing local dependencies; temporary alias/typecheck configs are removed before publication.
After the final three individually restored probes, clean parity/push/wire replay passes
**3 files / 98 tests** as the final restoration check. Collection parity remains exact at
**213 files**. No full release gate is represented by any of these focused results.
Final remote check: main `b6af598` remains board-only since `75209b2`; feature remains `288d6c6`.
OG's new suggestions `385b42c` names an unspecified independent reviewer, not a takeover or New
dispatch. It is not integrated here. Settings review `58bc7e0` is accepted, design only.

Next owner: Codex Third, Sol High, independently review this **finished cohesive author branch**
on settled `288d6c6`, including the host correction, merge resolutions and these two new mock
corrections—not merely the latest test diff. Immediate action: one consolidated final acceptance
review. Following-stage gate: independent acceptance before feature integration; designated
merger/reviewer owns its full release gate. Settings persistence, production, native/Build 18,
deployment and main publication remain separately owner-gated. No such action occurred here.

## Historical checkpoints — superseded status, preserved evidence

## Medium evidence checkpoint — blocked on automatic-lock parity

This extension starts from own `385293a`, aligned with settled feature `288d6c6`.
It adds five cases to existing suites, no runtime correction and no collection file:
confirmed RSVP after a membership move, two real public guest dispatch cases,
transport-failure durability, and the automatic-lock reproducer described below.
**Not ready for final acceptance.** No intermediate acceptance is requested.

### New runtime defect: first lock does not generate the mock lineup

`Slice 3: approving the threshold guest atomically locks and generates independent fixed sides`
starts with an accepted squad match, six verified players (three each side), minimum seven,
and one pending home guest. Before approval both real service and mock report six confirmed,
filling, no lock stamp, and no generated lineup. The home controller approves the guest through
the real `approveGuest` service and the mock operation. Server automatic lock assigns all seven
players within their persisted sides (four home / three away). The mock leaves all seven teams
and slots null. Exact assignment comparison fails **1/1 on clean, unmutated source**.

The mock's `updated` recomputes the detail and only generates an already-started, stale
provisional lineup while `lockedAt === null`; it has no first-lock generation branch.
The server's `applyStatusTransition` calls `generateAutomaticLineupOnLock` within its lock
transaction. This is a transition/composition correction, not mechanical test evidence.
Proposed High work: mirror first-lock automatic generation for accepted fixed-side matches,
retain ordinary team-mode behavior, first-lock history and provisional refresh, and prove
recovery behavior plus source immutability. Do not weaken the reproducer or change the
shared database instrument. Runtime implementation is deliberately unchanged on Medium.

The reproducer remains active, **not** `skip` or `todo`; this checkpoint therefore has a
known red targeted case and is not an integration candidate. Its later assertions (lock stamp,
unique positions, one keeper each side, one lock event and one lineup event) have **not** yet
been reached on the failing mock. They are not claimed as successful coverage evidence.

### Individually restored caller mutations

Each server and mock probe below ran separately; the two columns are distinct runs.
All production mutations were restored. Counts describe observed failures, not total cases.

| Removed caller boundary | Named case family | Server failures | Mock failures |
|---|---|---:|---:|
| Public ingress forwards explicit side | `%s public guest partitions reject invalid input without leaving a row` | 3 | 3 |
| Public ingress persists selected side rather than null | Same public partitions (pending / accepted controls) | 2 | 2 |
| Dual controller omission must not infer home | `controller-add omission with dual control=%s` | 1 | 1 |
| Approval refuses the other controller's persisted side | `pending guest visibility, approval and rejection stay on the controller's side` | 1 | 1 |
| Rejection refuses the other controller's persisted side | Same pending guest case | 1 | 1 |
| Approval preserves selected away side rather than writing home | Pending guest case plus `dual controllers can see and decide requests on both persisted sides` | 2 | 2 |
| Confirmed RSVP side survives current membership moving home to away | `a confirmed RSVP keeps its played side after membership moves, including withdrawal` | 1 | 1 |
| Explicit conflicting RSVP side must be refused | Confirmed membership case plus `ambiguous RSVP is refused and a selected side survives later conflicting input` | 2 | 2 |

This accounts for **16 individual caller probes**, in addition to historical matrices below.
The confirmed membership case proves the row exists and is verified first, moves membership
before service seeding, preserves the played side on conditional RSVP and withdrawal, refuses
explicit away selection, then refuses re-entry from out after home membership was lost.
It does not claim withdrawn rows retain the eligibility of confirmed rows.

### Real guest dispatch composition

`public %s guest ingress dispatches to its controllers only after commit` (home / away)
calls real `tapInAsGuest`, not a manually inserted row followed by a notifier call. The real
database transaction is observed with a delegating spy, not mocked. The local APNs sender
records transaction promise settlement and queries the committed pending row through the
outer database only after settlement. Assertions occur outside the best-effort sender so
notification error handling cannot swallow them. A pre-commit sender skips the outer read
to avoid a PGlite connection deadlock and fails the later assertion instead.

Dropping the caller's selected-side notification argument produces **2/2 failures** on exact
recipient sets (home host plus manager; away owner only). Moving actual notification into the
transaction, using its transaction handle and removing the post-commit call, produces
**2/2 failures** with `committed: false`. Each probe was applied and restored individually.
`public guest ingress remains committed when its real notification transport fails` additionally
proves the real service returns and retains one unverified ordinary guest after sender rejection.
No APNs network call is made.

### Validation and remaining gate

The three new dispatch cases pass **3/3**. A clean focused replay of both edited suites passes
**71 tests**, explicitly excluding only the known automatic-lock reproducer via
`-t '^(?!.*approving the threshold guest)'` (**2 files; 72 collected; 1 filtered**).
The reproducer separately fails **1/1**. Web and shared scoped typechecks pass.
Initial new dispatch assertions failed due to test fixture field mistakes (`awayResponse`
instead of the accepted timestamp, and `displayName` instead of `guestName`); those were
corrected in tests before passing baseline and mutation runs, not runtime corrections.
No full release suite ran and the earlier aligned 308-test result is not claimed for this extension.

Remaining checklist is still the nine-domain inventory below, reduced by the caller/dispatch
evidence above. Automatic-lock correction and successful composition evidence are now explicit
blockers; declined conversion cleanup, pending/checked-in/rating reachability and remaining
independent position/inherited-rule traceability also need closure before final readiness.
Fetch plus durable all-origin comparison found no replacement author or overriding New assignment.
The three advanced tips were Claude OG's board/demo `a69bae8`, OG's CV-183b test correction
`5e08fca`, and Third's CV-183b acceptance `2ce64ca`; their next work belongs to OG/Third/assembler,
not a new assignment for this seat. Main and settled feature remained unchanged.

Next owner: owner, approve Medium-to-High for the reproduced first-lock parity correction.
Immediate next author: Codex New, High after approval, correct and validate that boundary, then
finish the remaining evidence. Following-stage gate: one author-ready checkpoint, independent
Third High acceptance, then separately authorized integration. No production or Build 18 action.

## Latest base alignment: accepted feature `288d6c6`

The final assignment fetch found the feature line had merged current main
`75209b2`. This author branch now merges that accepted feature checkpoint on top of
the tested host correction `19d7c98`. It does **not** publish Slice 3 to the shared
feature line or main. Slice 3 remains an unfinished author checkpoint.

Three additive conflicts were resolved: server and mock rating submission keep both
the persisted-side refusal and upstream's account/block eligibility plus non-null
ratee identity; the database suite keeps both the played-side membership-change case
and all upstream block/accountless/reveal cases. Upstream retains its ordered profile
locks and bounded deadlock retry. No new rule, precedence exception, or shared-harness
semantics was chosen. Host-transfer source is unchanged from `19d7c98`.

Aligned focused checks: **14 files / 308 tests pass**, including the ten files listed
below plus server rating pure/database, moderation database and shared rating.
Branch-local web and shared typechecks pass. Individually disabling the server and
then mock persisted-side rating guard each makes **rating permits a checked-in
teammate but refuses a checked-in opponent** fail **1/1** through unexpected success.
After restoring both, clean parity plus Build 18 replay is **2 files / 73 tests pass**.
The earlier 237-test result describes the pre-alignment correction, not this merge.
Collection parity derives **213 files** from the aligned tree, not the older board's
212-file claim. The test filenames and runner settings match the incoming feature
base; Slice 3 modifies existing suites rather than adding collection files here.

Contribution-only diff hygiene against `288d6c6` passes. The incoming main merge
contains existing whitespace warnings in board/review/timeout documentation; those
upstream files are preserved, not silently reformatted. Incoming reviewed test
deletions belong to main's accepted history, not new Slice 3 consolidation. The
settings amendment `1f63fa7` remains separate and awaits independent design acceptance.
Temporary validation configs are removed before publication. No full release gate,
install, build, preview, deployment, production/shared database or main push ran.

Next owner: Codex New, Medium after owner profile switch, finish the remaining
matrix on this aligned base. Following-stage gate: author declaration of readiness,
then one independent Third High review before Slice 3 integration. Do not dispatch
an acceptance merely because the base-alignment checks are green.

## High correction: host-transfer actor and withdrawal subject

Owner switched this run to High. Base is own clean checkpoint `1cd3e39`, still
descended from settled feature `07b0ad6`; no feature integration or new settings
implementation is included. The authority defect reproduced below is now corrected,
not dismissed because mock and server formerly agreed. **The remaining Slice 3
matrix is still unfinished. Do not dispatch acceptance of this checkpoint.**

The dedicated server action uses the authenticated `hostId` parameter as actor,
locks the match, rechecks current authority through a separate host-transfer
predicate, and selects the locked current host as RSVP/role subject. Active home
owners/managers may initiate only squad-mode transfers; accepted-away broad control
does not grant host succession. Ordinary transfers remain current-host-only.
The dedicated action samples an unsupplied production clock after match-lock
acquisition; ordinary RSVP timing is unchanged. RSVP/role event `userId` still names
the affected subject, and host-transfer `userId` still names the successor. An
additive internal payload `actorUserId` records the initiating actor. There is no
wire enum/descriptor or schema change.

Mock follows the same narrow authority, current-host withdrawal, role-release and
action-window rules. If the current host has no roster row and has unambiguous home
membership, it records that host's out row, as the existing server path does; this
does not grant a new dual-membership inference rule. An unrostered controller actor
does not acquire a roster row merely by transferring somebody else's host role.

Permanent evidence adds **22 cases to the existing parity file**, retaining every
existing case. Four owner/manager × rostered/unrostered actor controls prove the
old host's row existed, withdraw it, keep the actor's RSVP timestamp/side unchanged
or absent, release only the old host's claimed role, and assert exact audit subjects,
actor and transfer payload. Seven refusal controls cover member, away owner/manager,
former home manager, archived home, stranger and ordinary non-host owner, retaining
server match/roster state and an empty event log. Five temporal controls cover draft,
cancellation, exact/past end and declined opponent. Two live controls retain ordinary
and squad current-host behavior. Separate controls prove post-lock time sampling,
current role revalidation after a previously issued capability, unambiguous missing
host-row handling, and transaction rollback when the transfer audit fails. Clock
advancement is injected immediately after the real loader returns, not claimed as a
multi-process concurrency experiment.

### Individually observed and restored correction probes

All probes target `mock-server.database.test.ts` through the temporary branch-local
config; each production-source edit is applied alone and restored before the next.

| Boundary | Individual mutation | Observed red |
|---|---|---|
| Server home-controller actor grant | Replace separate predicate with actual-host-only | 4 owner/manager controls: unexpected `forbidden` |
| Mock same actor grant | Restore direct actual-host-only guard | Same 4 controls: unexpected `forbidden` |
| Server home-only authority | Substitute broad `canManageMatch` | 2 away-owner/manager controls: unexpected success |
| Mock home-only authority | Substitute broad `controlsMatch` | Same 2 controls: unexpected success |
| Server actor is not withdrawal subject | Set `subjectUserId = args.userId` | 4 controls: null successor in rostered cases; ambiguous-side refusal in unrostered cases |
| Mock actor is not withdrawal subject | Set current-host subject to acting user | 4 controls: actual host remains in, or ambiguous-side refusal |
| Server role-release subject | Release roles claimed by actor instead of subject | 4 controls: old host's ball role remains claimed |
| Mock role-release subject | Release actor's roles instead of current host's | Same 4 controls: old host's ball role remains claimed |
| Initiator audit attribution | Record subject as `actorPayload.actorUserId` | 4 controls: RSVP audit payload mismatch |
| Transfer's post-lock clock | Reuse `requestedAt` | 1 exact-end injected-clock control: promise resolves instead of `rsvp_closed` |
| Server active home authority | Remove only authority loader's archived filter | 1 archived-home control: unexpected success |
| Mock active home authority | Remove only archived-home predicate clause | Same 1 control: unexpected success |
| Current controller role | Treat every membership role as control | 1 previously-issued-capability/demotion control: unexpected success |
| Transactional transfer audit | Replace awaited host-transfer event with fire-and-forget | 1 audit-failure control: action resolves rather than rolling back |

Restored focused validation: **10 files / 237 tests pass**; branch-local web and
shared `tsc --noEmit` pass. The selected files are parity, host selection, RSVP pure
and database, general mock, push database, squad contract, mock rating, match-rules,
and the unchanged Build 18 wire guard. Command:

```text
node .../node_modules/vitest/vitest.mjs run --config vitest.svs-local.config.ts
  apps/web/src/server/parity/mock-server.database.test.ts
  apps/web/src/server/match/host.test.ts
  apps/web/src/server/match/rsvp.test.ts
  apps/web/src/server/match/rsvp.database.test.ts
  packages/shared/src/mock/index.test.ts
  apps/web/src/server/push/match-events.database.test.ts
  packages/shared/src/squad-vs-squad-contract.test.ts
  packages/shared/src/mock/rating.test.ts
  packages/shared/src/match-rules/index.test.ts
  packages/shared/src/build-18-wire.test.ts
```

Initial new tests exposed author setup errors (role wire objects, viewer capability
location, private stranger reads and a dual-membership missing-host-row fixture).
Those are corrected explicitly; no runtime authority expectation was weakened to
match the defect. Temporary validation configs are removed before publication.
No full release suite, production/shared DB, migration, install, build, preview,
deployment, feature integration or main publication ran.

Next owner: Codex New, Medium after owner profile switch, finish remaining author
partitions and individual mutations (ingress/decisions, persisted RSVP side,
automatic lock/position allocation, invitation cleanup and guest-dispatch composition).
Following-stage gate: one independent Third High finished-article review only after
the audit declares ready. This correction does not make its author an independent
reviewer, and the separate settings design amendment is not runtime authorization.

## Historical checkpoint: host-succession reproducer before the correction

## Host-succession evidence and newly reproduced contract defect

Third re-review `aaf9e24` confirms the three original corrections but holds the
unfinished matrix. This continued Medium run adds these individually restored rows:

| Rule | Individual mutation | Observed red |
|---|---|---|
| Host nominee must have persisted home side | Remove only mock candidate's home-side equality | **host transfer never selects the nominated away-side player**: 1 host-ID mismatch |
| Same server nominee boundary | Remove only server candidate's home-side equality | Same parity case: 1 host-ID mismatch |
| Persisted home side does not replace current home membership | Remove only mock candidate's home membership check | **host transfer excludes a nominated former home member**: 1 host-ID mismatch |
| Same server membership boundary | Remove only server `activeHomeMemberIds.has` filter | Same new parity case: 1 host-ID mismatch |

The former-member control retains a verified home roster row but removes its user
from home membership before seeding. Both normal implementations choose a different
confirmed home member. This is new evidence in the existing parity file, not deletion.

### Blocking actor-authority defect (not a mutation result)

Accepted `SQUAD_VS_SQUAD_BRIEF.md`, **Authority and visibility**, permits the current
host **or an active home owner/manager** to initiate host transfer. On restored
`6828aac`, eligible non-host home owners and managers both receive `forbidden` from
both implementations. Away/private/inactive ambiguity is not involved. The temporary
two-case diagnostic observed **2 failures**, each:
`[mock: forbidden, server: forbidden]`, expected `[success, success]`.

Cause: mock `transferHost` requires `match.hostId === currentUserId`; server
`dropHostAndTransfer` sets `mustBeHost: true` and uses the acting ID as the RSVP
subject. Merely accepting the owner's role would drop the wrong user's RSVP and
would not transfer the actual host. Parity agreement therefore does not prove the
accepted actor contract. Do not change this reproducer to expect forbidden.

Reproducer retained here; temporarily insert into the existing parity describe with
its `squadWorld`, `first` and `seedServer` helpers, then run `-t 'diagnostic: non-host'`:

```ts
it.each(["owner", "manager"] as const)("diagnostic: non-host home %s can initiate transfer", async (role) => {
  const { state, match, home } = squadWorld();
  const actor = first(match.players.filter(p => p.userId !== match.hostId && p.squadId === home.id), "actor");
  const nominee = first(match.players.filter(p => p.userId !== match.hostId && p.userId !== actor.userId && p.squadId === home.id), "nominee");
  state.currentUserId = actor.userId!;
  home.memberRoles = { ...home.memberRoles, [state.currentUserId]: role };
  await seedServer(state, match);
  const mock = createMockApi(state);
  const outcome = async (run: () => Promise<unknown>) => {
    try { await run(); return "success"; }
    catch (error) { return (error as { code: string }).code; }
  };
  expect([
    await outcome(() => mock.transferHost(match.id, { nomineeId: nominee.userId })),
    await outcome(() => dropHostAndTransfer(harness.db, { matchId: match.id, hostId: state.currentUserId, nomineeId: nominee.userId, now: NOW })),
  ]).toEqual(["success", "success"]);
});
```

The diagnostic was removed from executable tests after capture (no pre-existing
test removed), so this pushed author checkpoint remains clean; the defect is not
claimed fixed or green. Proposed correction: distinguish authenticated actor from
locked current host, authorize host/active home controller, mutate the actual host's
RSVP/roles and select an eligible home heir under the same match lock. Attribute audit
events truthfully to actor and subject; retain ordinary current-host behavior and
deny away-only controllers. This authority/transaction composition warrants High
before implementation; no runtime source was changed in this run.

Clean restored branch-local parity and unchanged Build 18 guard: **2 files / 51
tests pass**. Diff hygiene passes. No full suite ran; the diagnostic failures above
remain the authority gap, not part of the clean replay's success claim.

Next owner: Codex New, High after owner profile switch.
Immediate action: implement the accepted home-controller transfer rule with the
reproducer as permanent regression coverage, then finish the remaining matrix.
Following-stage gate: independent Third High acceptance of one finished article;
no feature/main integration, production or Build 18 changes in this checkpoint.

## Continued author evidence after `2e8417f`

Current main `ee7e850` spot-checks the lookup correction; it does not make this
unfinished audit an acceptance. No takeover or new Codex New assignment was found.

| Design rule | Individual mutation | Named test / observed red |
|---|---|---|
| Rating uses persisted played sides, not an opposing participant | Disable only mock rater/ratee side refusal | **rating permits a checked-in teammate but refuses a checked-in opponent**: 1 unexpected-success failure |
| Same server rating boundary | Disable only server rater/ratee side refusal | Same parity case: 1 unexpected-success failure |
| Guest approval refreshes an automatic provisional fixed-side lineup | Disable only mock `updated` stale-refresh branch | **approving a guest refreshes an uneven provisional lineup within fixed sides**: 1 assignment mismatch |
| Same server composition boundary | Make only `refreshProvisionalAutomaticLineup` return null at its guard | Same parity case: 1 assignment mismatch |

The rating case moves the rater's current membership to away before seeding while
keeping its played side home. The provisional case first proves the guest is unverified
and unassigned, then approves it and compares all persisted sides/teams/slots. Both
implementations stay unlocked, advance revision, clear staleness and retain uneven
home 4 / away 3 counts. This is test-only coverage in the existing parity file.

All four probes were restored. Clean branch-local parity plus unchanged Build 18
guard: **2 files / 50 tests pass**. Scoped branch-local web typecheck and diff hygiene
pass. Temporary configs removed before push; no production sources remain changed,
no full release run or installation occurred.

Still outstanding: exhaustive ingress/decision rule removal evidence, confirmed-side
immutability after membership changes, host authority/succession partitions, automatic
lock and independent position partition mutations, invitation cleanup traceability,
and guest notification dispatch composition. Existing earlier reds are retained below;
they do not establish every subrule in these groups. No intermediate review requested.

## Held-review correction checkpoint

Dispatch main `198241d`; independent HOLD `2c138e9` against `9652eb2`.
The three specified corrections are implemented, but the full nine-group author
matrix below is still unfinished. **Do not request High re-review of this checkpoint.**

- Both mock direct lookup paths now assert home/away availability before returning
  a mutable match. The list-only degraded projection does not use these lookups.
- Parity executes eligible controls and unavailable-home/unavailable-away refusals
  for RSVP, controller-add, public guest ingress, approval, rejection, host transfer
  and rating. Refused server writes retain match, roster and rating snapshots.
- Push tests now assert exact home/away/ordinary recipient sets, dual-controller
  deduplication, member exclusion, preference opt-out, guest copy and a committed
  pending row remaining intact when the notification sender fails. That final case
  tests post-commit notification failure containment, not the entire ingress route's
  dispatch composition.
- Restore all three accepted `cancelMatchInput` assertions inside **addresses every
  invitation operation through a dedicated additive route**: legacy `{}`, UUID
  `actingSquadId`, and non-UUID refusal. The previous survivor claim was incorrect.

### Individually observed correction mutations

| Rule | Individually removed/inverted code | Observed red |
|---|---|---|
| Direct ID operations refuse unavailable squads | Remove only `findMatch` availability call | 2 parity cases fail through unexpected success (home and away) |
| Public slug ingress refuses unavailable squads | Remove only `findBySlug` availability call | 2 parity cases fail through unexpected success (home and away) |
| Guest request targets chosen side controllers | Replace recipients with `[facts.hostId]` | 2 push failures: missing home managers and wrong away recipients |

Every mutation was restored before **6 files / 134 tests passed**, including parity,
push, squad contract, general mock, mock rating and the unchanged Build 18 wire guard.
Branch-local web and shared typechecks and diff hygiene pass. Temporary local-source
Vitest/TypeScript configs are removed before publication. No full release suite ran.

### Named contract survival check

Static `it`/`expect` call-site counts (not runtime assertion totals):

| Tree | Named cases | `expect` call sites |
|---|---:|---:|
| Accepted feature `07b0ad6` | 13 | 51 |
| Held Slice 3 `9652eb2` | 15 | 54 |
| Corrected checkpoint | 15 | 57 |

Compared each accepted feature `it` declaration by its full name with the corrected
file: **none missing**. Slice 3 retains its two additional names: **keeps accepted
public guest and controller-add ingress on explicit persisted sides** and **generates
and validates the mock lineup against persisted squad sides**. The three restored
cancel assertions account for 54 → 57; no test or assertion was deleted here.
This named check is specific to the affected contract file, not an assertion that
every earlier merge across every test file has been exhaustively audited.

Next owner: Codex New, Sol Medium.
Immediate action: finish the outstanding rule partitions, composition evidence and
individual removal matrix; then provide one exact checkpoint to Codex Third.
Following-stage gate: completed author matrix before the independent High re-review;
feature integration, main publication and production/Build 18 holds remain unchanged.

## Settled feature-line incorporation

Owner dispatch on current main requires incorporating feature `07b0ad6` before
Third's held review. Merge `66ad8ff` does so without conflicts, retaining the accepted
Slice 2 history and attendance correction `8049bb4`. Focused branch-local parity and
attendance replay: **2 files / 47 tests pass**; diff hygiene passes. No production
implementation or runner configuration changed. The incomplete author-removal checklist
below remains explicit; this merge is not a claim that every rule has mutation evidence.

Codex New, Sol Medium. Workflow source: current `origin/main:WORKPLAN.md` at
`6bdcd75`: every touched operation needs parity; every stated rule needs an individually
removed-rule failure. The settled Slice 2 base is accepted `8cea63b`, incorporated
in Slice 3 merge `3fb9fc1`. OG's independent ACCEPT is recorded at `fc916fb` in
`docs/product/SQUAD_VS_SQUAD_SLICE_2_ACTIVE_SIDE_REVIEW.md`. Current main `6bdcd75`
and persistence feature base `c379987` are ancestors of this tree. The review must
name the final pushed Slice 3 checkpoint, not an earlier uncorrected base.

## Settled-base parity extension

The focused parity probe now passes **26 cases**. New partitions cover public guest
pending/accepted/declined/ordinary side selection, rejection without a roster write,
single-controller inference, dual-controller omission refusal and decisions on both
side queues. Lineup evidence explicitly excludes an unverified pending guest from
confirmed count and assignments; ratings use the persisted played side even after
the rater's membership moves to the opposing squad. The inherited suspension
controls now assign valid persisted home/away sides to their four players; their
refusal precedence and no-write assertions are retained.

Scoped branch-local web typecheck and diff hygiene pass. This extension is clean
test evidence, **not** completed removal-mutation evidence for these new partitions.
The remaining checklist below still gates the single finished-article review.

## Operation inventory

Inventory follows the production diff `b2751a0..bc9b34a`, not changed test names.
Shared-helper callers are also composition surfaces, not assumed covered by a helper test.

| Direct operation / surface | Current parity evidence |
|---|---|
| listMatches / server list | Suspended-opponent row; side-scoped pending-guest count (added here) |
| getMatch / server get | Pending-guest visibility, selected RSVP side, generated/saved lineup |
| getMatchBySlug / getBySlug | Side-scoped pending-guest visibility and count (added here) |
| getPublicMatch | Unverified guest marker and invitation-side choices |
| setRsvp | Dual-member omission, selected side, conflicting re-selection |
| addPlayer | Uncontrolled side refusal; selected controlled side |
| tapInAsGuest | Accepted-side omission refusal; selected away-side persistence |
| approveGuest | Other-side refusal; own-side approval preserves persisted side |
| rejectGuest | Other-side refusal; own-side successful rejection |
| generateLineup | Exact generated assignments and persisted-side team mapping |
| saveLineup | Valid save; complete cross-side swap refusal |
| ratePlayer / submitRating | Checked-in teammate succeeds; checked-in opponent refuses |
| transferHost / dropHostAndTransfer | Away nominee excluded; resulting host agrees |
| Automatic/provisional lineup refresh | Internal composition surface: dedicated mutation/parity still required |
| Guest-request notification delivery | External side effect: recipient/copy probe still required; parity alone is not delivery proof |

The diff context's `me` method is unchanged and is not counted as a newly implemented operation.
The existing probe does not establish exhaustive inputs or every field for the represented operations.

## Individually restored mutation evidence

Each mutation ran alone. All production sources were restored before the final clean replay.

| Removed rule | Probe | Observed result |
|---|---|---|
| Dual-member omission must fail | resolveSquadRosterSide unit slice | 1 failure |
| Pending excludes away | resolveSquadRosterSide unit slice | 1 failure |
| Accepted admits away | resolveSquadRosterSide unit slice | 1 failure |
| Declined is closed | resolveSquadRosterSide unit slice | 1 failure |
| Ordinary roster side remains null | resolveSquadRosterSide unit slice | 1 failure |
| Explicit selection must be in the available controlled sides | controller-add parity | 1 failure, unexpected success |
| Server save enforces persisted squad/team mapping | lineup parity | 1 failure, unexpected success |
| Mock save enforces persisted squad/team mapping | lineup parity | 1 failure, unexpected success |

The complete-side swap replaces a one-player crossing input. It preserves headcounts, unique slots
and contiguous ordinals, isolating the squad/team boundary from generic lineup validity checks.
This is a stronger input partition, not a test deletion or production semantics change.

## Remaining author work, before final High review

The following rule partitions require explicit traceability and individual mutation evidence.
Existing unit/database assertions may supply it, but presence is not yet observed-removal evidence:

1. Pending public legacy omission infers home; explicit away/unrelated selection leaves no row.
2. Accepted public home/away controls; unrelated side refusal; declined/conversion transition cleanup.
3. Single controlled side inference, dual-controller omission, and dual guest listing/decisions.
4. Pending guest exclusion from confirmed count, locking, lineup and ratings; approval preserves side.
5. Confirmed-side immutability after membership changes, and same-side rating based on played side
   rather than current membership.
6. Home-only host-transfer actor and nominee eligibility, including membership/role changes.
7. Fixed uneven sides without balancing/borrowing, independent position assignment, and automatic
   lock/provisional-refresh composition.
8. Side-scoped guest push recipients and best-effort post-commit delivery.
9. Slice 2 inherited rules must retain their existing evidence and incorporate the accepted
   `8cea63b` correction before the finished combined article is submitted.

This checkpoint does **not** request another intermediate review. OG accepted the narrow
`8cea63b` correction; Third's reserved High pass is for the finished Slice 2+3 article.

## Clean checkpoint validation

Focused parity, match-rules and unchanged Build 18 wire suites: **3 files / 96 tests pass**.
Scoped web typecheck and diff hygiene pass; collection parity remains exact at 212 files.
No production implementation remains modified. Temporary exact-workspace-export Vitest aliases
resolve this worktree's shared/db source rather than the other checkout behind dependency junctions;
they are removed before publication. No install, migration, shared harness, runner/lane adoption,
release suite, deployment, preview or production write occurred.

Next owner: Codex New, Sol Medium.
Immediate action: finish the remaining author partitions/mutations on settled `8cea63b`,
then provide one completed combined handoff naming the exact pushed checkpoint.
Following-stage blocker: no final review claim until this audit is complete; independent final
High acceptance before feature integration, plus owner release clearance before main/deployment.
