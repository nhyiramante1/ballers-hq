# Multi-squad product brief

> **Implementation delta, 2026-08-21:** owner rename/archive is implemented locally on
> `codex/squad-lifecycle`. Rename changes only the trimmed display name; the normalized handle
> remains immutable. Archive is owner-only, idempotent, and one-way in V1, keeps membership and
> match history, and closes join/invite/new-Call-Ball entry points. The legacy bootstrap squad is
> not archivable while new accounts still join it automatically. No schema or migration change
> was needed.

**Status:** owner-approved product direction, ready to be placed on the dispatch board. This
document does **not** authorize a production migration or any Neon write; each live database
write still needs fresh owner approval.

## Outcome

Calvin Ballers supports many independent groups without turning the app into one enormous
people list. A player can create, discover, join, leave, and switch between squads. They see
their combined match life on Home, then inspect one squad at a time in the Squad tab.

The vocabulary is deliberate:

- The Home heading is **Your matches**. It must not say “Your balls.”
- **Call ball** remains the action label for creating a match.
- A squad is a discovery and match-visibility boundary, not a separate copy of a player’s
  account, rating, reliability, or match history.

## Owner decisions

1. A player may belong to multiple squads, for example **Mandem Ballers** and **Monday
   5v5s**.
2. Squad names are globally searchable. Joining is immediate and requires no invitation,
   host approval, or member permission in v1. Invite-only can be layered later.
3. The Squad tab shows one selected squad at a time, with a clear switcher for every squad
   the viewer belongs to. It also provides search, Join, and Create actions; it is not a
   giant global member dropdown.
4. Home combines matches from every squad the viewer belongs to. Every card identifies its
   squad, so a combined feed is never ambiguous.
5. Calling a match requires selecting a squad. For a single-squad member this can be
   preselected; for a multi-squad member the selected squad must be explicit and visible.
6. Leaving a squad is self-service. If the departing member hosts future squad matches,
   automatically transfer each eligible match to the most reliable confirmed current squad
   member. If no eligible candidate exists, cancel it. Record a human-readable reason and
   notify the affected players when push delivery is available; do not make either outcome
   silent.
7. Player ratings, reliability, positions, and history are global to the person across all
   squads. Squads must not create duplicate player identities or reset a player’s record.
8. A public shared match link remains public: it can show its poster and continue through the
   existing guest tap-in flow. It does not grant squad membership or normal in-app discovery.

## V1 defaults that make public discovery unambiguous

- Create a normalized, case-insensitive unique squad handle from the requested name. The
  display name may be changed later, but the public search/join target must stay
  unambiguous. Search results should show only safe discovery data: name/handle and member
  count, not match lists or member profiles.
- The creator is the initial member and is the squad owner for maintenance actions such as
  rename/archive. This is **not** an approval role: every person may join or leave freely.
- Do not build invitations, join requests, private squads, member kicking, or cross-squad
  administration in this slice. They are later policy layers, not hidden V1 behaviour.

> **Later owner direction, 2026-08-22:** a Public/Private control is now explicitly parked for
> the squad manage/settings surface, changeable by owners and managers. This does not alter the
> public V1 defaults in this brief and does not authorise implementation yet. The future brief
> must settle discovery, admission, existing-member, direct-link, notification, and audit
> behavior before any schema or API work begins.

## Data model and invariants

Add a migration and schema support for:

```text
squads
  id, name, normalized_handle (unique), created_by, created_at, archived_at?

squad_members
  squad_id, user_id, joined_at
  unique (squad_id, user_id)

matches
  squad_id (required after backfill)
```

Required invariants:

- A normal in-app match belongs to exactly one squad.
- A normal RSVP requires current membership of that match’s squad. Server enforcement is
  required; hiding a button is not authorization.
- A current member can read normal matches for that squad. A non-member cannot enumerate or
  read them through authenticated match APIs.
- A player keeps access to matches they host or already joined after leaving the squad, so
  their upcoming commitment and history do not disappear. They cannot discover newly-created
  squad matches or make new normal RSVPs until they rejoin.
- Existing accepted attendance and ratings never move or duplicate when membership changes.
- A public match read remains its separately shaped, privacy-filtered route; it must not
  accidentally expose the squad roster or turn every squad match into a public API object.
- A user cannot leave a squad inside a transaction that leaves a future hosted match without
  either a valid transfer or an explicit cancellation.

### Legacy backfill

Create one canonical legacy squad, **Calvin Ballers**, then assign all existing real
profiles/matches to it during the migration. Keep demo isolation rules intact. The migration
must be idempotent enough for a controlled retry and must be reviewed before it is ever run
against Neon.

## API contract

Extend the shared contract and both mock/HTTP implementations together. Do not add a mobile
only shape.

Minimum operations:

- `listMySquads()` — joined squads and the information needed by the selector.
- `searchSquads(query)` — global name/handle search using a bounded query; safe discovery
  fields only.
- `createSquad(input)` — creates the squad and creator membership atomically.
- `renameSquad(squadId, input)` — owner-only display rename; stable handle unchanged.
- `archiveSquad(squadId)` — owner-only one-way V1 archive; retained history, no new activity.
- `joinSquad(squadIdOrHandle)` — immediate, idempotent membership.
- `leaveSquad(squadId)` — performs the transfer-or-cancel transaction and returns its
  affected-match outcome so the client can explain it immediately.
- `getSquad(squadIdOrHandle)` — selected-squad overview for a current member.
- Match list/create/read methods gain squad context and enforce the visibility rules above.
- `getMatchBySlug(slug)` must be a direct contract/API operation. The mobile shared-match
  route must not scan an authorised match list to resolve a public deep link.

Return stable error codes for at least: unknown squad, archived squad, not a member,
not-allowed-to-leave, and normal-RSVP-requires-membership. The public guest path continues
to use its own existing eligibility/approval rules.

## Mobile and web behaviour

### Home

- Title: **Your matches**.
- Merge match cards from every current squad membership.
- Display the squad name on each card.
- Do not replace “Call ball” with “Create match” unless the design owner deliberately changes
  that action language.

### Squad tab

- Default to the last selected joined squad; otherwise the first joined squad.
- Give joined squads a compact switcher/sheet, not a giant people picker.
- A selected squad displays only that squad’s members and matches.
- Expose **Find a squad**, **Join**, and **Create a squad** without making global member
  lists visible.
- A player with no squad gets the same discovery/create surface rather than an empty dead end.

### Match creation and links

- Call Ball defaults to the active/last-used squad and makes the target squad explicit before
  publishing.
- Shared links preserve their original destination through sign-in and mobile deep linking.
- Public visitors retain the public poster and guest tap-in experience; app members must not
  gain normal RSVP rights merely by opening a link to a squad they left or never joined.

## Connected owner decisions

These belong in the same implementation plan because the new account and squad surfaces
will otherwise conflict:

- **Account:** Profile opens an Account screen, rather than adding a new bottom tab. It owns
  the single match-notifications toggle and sign-out. Sign-out is immediate (no extra
  confirmation) and returns to signed-out Home.
- **Positions:** select up to two preferences, primary then secondary, from Goalkeeper,
  Defender, Midfielder, and Forward. These are soft future team-balancing preferences: try
  to spread them, but make teams even when the roster is uneven. Selecting Goalkeeper does
  not automatically claim the match-day keeper role.
- **Ratings:** close after 24 hours. A rated player sees the aggregate average and the names
  of people who rated them, but never a name-to-score mapping. No rating notes in v1.

## Delivery sequence

1. Freeze the shared API/model changes and write migration plus migration tests.
2. Implement authorization and atomic leave/host-transfer-or-cancel server behaviour.
3. Add mock fixtures and the HTTP adapter in lockstep with the contract.
4. Build the Squad selector/search/create/join/leave surfaces and Home’s combined feed.
5. Add direct slug lookup and test sign-in/deep-link destination preservation.
6. Wire account sign-out and position preferences without touching the design-owned screens
   unless that task is explicitly released.
7. Once push infrastructure is available, deliver the transfer/cancellation notifications;
   until then preserve the reason in the returned result and match record rather than claiming
   a notification was sent.

## Required tests

1. A player in Mandem Ballers and Monday 5v5s sees both squads’ matches on **Your matches**,
   each labelled, but the Squad tab scopes to the selected squad.
2. Search finds a global squad by name/handle; join is immediate and repeated join is
   idempotent. Search does not leak member or match details.
3. A non-member cannot list/read a squad match or submit a normal RSVP. A public shared link
   still works through the public/guest contract.
4. Leaving removes discovery and new normal RSVP access but retains the leaver’s existing
   future attendance and historic match access.
5. A leaving host transfers each future match only to an eligible confirmed current member,
   choosing the reliability winner deterministically; no candidate cancels the match with a
   persisted explanatory reason.
6. Create/join/leave are transaction-safe under concurrent requests and cannot produce
   duplicate membership or an orphaned host.
7. The legacy backfill gives every existing real match one squad without changing its
   attendance, ratings, public privacy shape, or demo isolation.
8. A direct `getMatchBySlug` resolves a shared deep link without relying on an authorised
   list response.
9. Position selection preserves primary/secondary order, limits to two, accepts Goalkeeper,
   and does not mutate match-day roles.
10. Ratings expose only aggregate plus rater names after the 24-hour window; no individual
    score attribution or note exists in v1.

## Non-goals for this brief

No invite-only squads or private discovery in this implementation slice; those are now parked
as a later owner/manager visibility setting. No live chat, inter-squad rankings, duplicate
profiles, separate per-squad reliability, or a hard position-constrained team builder. Those
would complicate the boundary this slice is intentionally keeping simple.
