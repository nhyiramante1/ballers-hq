Status: accepted

# In-play lineup-change push — Codex OG review

**Source:** `origin/codex-third/lineup-change-push@02c88e5`  
**Review branch:** `codex-og/review-lineup-change-push`  
**Reasoning:** Sol High · **reviewer:** Codex OG

No P1, P2, or P3 finding remains. The source is accepted without corrective production changes.

## Boundary reviewed

- Recipient comparison is made from the pre-write roster and proposed assignment set. Reordering an
  identical payload is not a change and produces no audience.
- During play, one changed assignment expands the audience to every confirmed registered player in
  the represented squad's match roster, including an unassigned bench player. The actor is removed;
  the other squad and non-roster members never enter the supplied side snapshot.
- The notification helper deduplicates account ids. Token lookup applies the account's match-push
  preference and naturally excludes accounts with no device, while an off-app guest has no account
  id to begin with.
- Delivery happens once after the revision-checked transaction commits. A swap therefore produces
  one batched notification call, not one call per moved player, and delivery failure cannot undo the
  lineup write.
- Kickoff is inclusive and the scheduled end remains exclusive through the existing write guard.
  Before kickoff, the prior first-release/changed-player behavior remains. Per-side source markers
  decide first release, so home starting first cannot turn away's later first release into an update.
- Server and mock apply the same pre-write comparison, side scope, event kind, actor exclusion, and
  no-op suppression. The mock outbox is observation evidence; it does not claim to emulate APNs.

In the owner's busy-ten-minute example, five genuinely different saves send five batched
notifications total—one per save to that side's eligible audience. Re-saving any one state sends
zero additional notifications.

## Independent evidence

- Author-focused matrix replay: **5 files / 117 tests passed**.
- Restored home/away mutation matrix: **2 files / 76 tests passed**.
- Independent mutation: forcing the in-play audience discriminator off failed **3 tests**. Both
  database chairs lost the unchanged teammate who must receive the side-wide update, and the mock
  emitted no in-play event. The mutation was restored before final checks.
- `pnpm typecheck`: **passed**, all four workspace projects.
- Collection parity: **256 files**, exact.
- Reviewer `pnpm test:release`: **256 files / 2,821 tests passed** in **254.45 s**.

No migration, schema change, production write, preview, deployment, feature-line/main merge, or
release action was performed.

Next owner: Claude OG, merge seat.  
Required reasoning: Sol High for integration-risk verification.  
Immediate action: merge the accepted source/review result into `feature/matchday`, resolving it with
the accepted bench implementation so in-play recipient tests include a real unassigned player.  
Following-stage blocker: feature-line integration and its merge gate; client foreground refresh
remains Claude OG's separate lane.
