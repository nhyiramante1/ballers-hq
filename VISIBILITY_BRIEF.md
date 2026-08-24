# Visibility model — user privacy, squad privacy, and the manager badge

**Written 2026-08-24, Claude OG, owner-directed.** Build 13 adds three things the owner decided
to bring in together: a **user public/private** setting, a **squad public/private** setting, and a
**manager badge**. Friends were considered and left out. The owner's other instruction was
**design the whole model first, ship in stages** — this document is that model. Implementation
dispatches reference it; they do not re-derive it.

**Why one document for two settings.** User visibility and squad visibility *compose* — a private
user in a public squad, a public user in a private squad, a private user's name on a public match
link. The failure this board keeps catching (CV-52: "can a match silently disappear?") is exactly
several visibility rules interacting where a missed case leaks or over-hides. So the rules are
defined together and the composition is stated explicitly, even though the settings ship in stages.

---

## The governing rule

**Visibility is a property of each entity, resolved independently, and the effective exposure of any
surface is the *most restrictive* rule that applies to it.** A public squad does not make a private
user's name public. A private squad's roster is never exposed through a match link even if every
member is public. When two rules disagree, the more private one wins.

Everything below is an application of that one sentence.

---

## User public/private

A new `profiles.visibility` column (`'public' | 'private'`). **Default `public`** — matches today's
behaviour, avoids silently hiding existing players, and keeps squad discovery working. Private is
opt-in from Account. *(Owner decision point 1 — see below — if you'd rather default private for
safety, that flips here.)*

| Surface | Public (today) | Private |
|---|---|---|
| Global player search / `/api/players` | You appear (this is CV-79's open gap — private is its answer for those who want it) | Hidden to non-squadmates; squadmates still find you |
| Profile view (CV-82) | Anyone signed in can open your card | Only people who share at least one squad with you |
| **Public match page (`/m/[slug]`)** | Your **full name + Snapchat handle** show to any stranger with the link | **First name only, no handle**, to non-squadmates; full to squadmates |
| Rating reveal | Double-blind already (no name↔score map below three raters) | **Unchanged** — the reveal rule is stricter than this setting and already governs it |

**The public-match-page row is the reason to do this at all.** Today a link shared on Snapchat
shows real names and handles to strangers. This is the concrete privacy win, and it is *positive*
for App Review, not a complication.

"Squadmate" = shares at least one **non-archived** squad membership with the viewer. That predicate
is the whole access check for private users; write it once, in `match-rules` or a `visibility`
module, and let every surface call it — never re-derive it inline (CV-64's duplicate-rule shape).

---

## Squad public/private

A new `squads.visibility` column (`'public' | 'private'`). **Default `public`** — every existing
squad keeps its current searchable, immediate-join behaviour; the column is defaulted, not
backfilled, exactly as `squads.timezone` was.

| Surface | Public (today) | Private |
|---|---|---|
| Squad search by name/handle | Findable | **Hidden from search results** |
| Joining | Immediate, no approval | **Invitation only** (reuses the existing `squad_invitations` table, CV-77) |
| Direct handle link | Opens, joinable | Shows squad name + "invite only" — **never the roster** |
| Shared match link (Snapchat) | Roster already filtered | Roster filtered — **unchanged**, and non-negotiable |
| Who may change it | — | **Owner and managers only**; ordinary members cannot |
| On flip public→private | — | Existing members stay; new joins gated to invitations |
| On flip private→public | — | Search + immediate join re-open; outstanding invitations stay valid |

**Invitation-only is the MVP join mechanism, deliberately**, because `squad_invitations` already
exists and membership already flows through `joinSquad` on accept. **Request-to-join** (a user asks,
owner/manager approves) is the natural stage-3 addition but is *not* in the first cut — it inverts
the invitation direction and needs its own pending-state surface. Ship invite-only first.

**The roster is the crown jewel.** A private squad exists to not be browsable. Every reader that
could surface a member — the handle-link page, the public match page, player search — must apply the
squad filter. This is the composition risk; enumerate those readers before editing any of them.

---

## How they compose

The viewer stands in one of three relationships to whatever they are looking at:

```
squadmate            shares a non-archived squad with the subject
authenticated other  signed in, shares no squad
stranger             unauthenticated, arrived via a shared link
```

The four setting combinations, resolved by "most restrictive wins":

| User × Squad | Squadmate sees | Authed other sees | Stranger (match link) sees |
|---|---|---|---|
| public · public | everything | full profile, full name | full name + handle |
| **private · public** | everything | cannot open card; name shows in squad context | **first name only** |
| public · **private** | everything | squad hidden from search; user still visible where already surfaced | full name + handle *(the user chose public)* |
| **private · private** | everything | squad hidden; card closed | **first name only, roster never listed** |

**Read this table as the test matrix, not just prose.** Each private cell is an assertion with two
zones — a squadmate who *should* see, and a non-squadmate who *should not* — because a gate can fail
by hiding too little and by hiding too much (CV-95's lesson). A test that only checks the hidden
case passes a gate that hides everything from everyone.

---

## Manager badge

**Pure UI. No schema, no contract, no server change.** The `manager` role already exists
(`SQUAD_ROLE = ["owner", "manager", "member"]`), is assigned through `updateSquadMemberRole`, and is
already delivered to the client on `squadMemberSchema.role` and `viewerRole`. The badge only renders
what is already there.

- **Where:** beside a manager's name in the squad roster, and on their match-roster row.
- **Who sees it:** everyone who can see the squad — who manages a squad is useful, not sensitive.
- **Design:** a kit-patch-style badge or a small labelled icon, per DESIGN_DIRECTION's approval of
  "kit-patch-like badges." **Not colour-only** — carry it in a glyph plus an accessible label
  (`accessibilityLabel="Manager"`), because colour-only status is rejected. Distinguish `owner`
  from `manager` if both are shown, or show owner separately — decide with the roster's existing
  hierarchy.
- **Cost:** one small component and its placement. It is the cheapest of the three and has no
  migration, so it can land first and independently.

---

## Migrations — the owner's, and the only frozen-file work here

Two columns, both defaulted so nothing needs backfilling:

```
profiles.visibility  text NOT NULL DEFAULT 'public'   -- 'public' | 'private'
squads.visibility    text NOT NULL DEFAULT 'public'   -- 'public' | 'private'
```

Text enums, not booleans — a future third state (e.g. squad "request-to-join", user "squadmates
only vs fully hidden") extends without a type change. `schema.ts`, `contract.ts`, `types.ts` and
`migrations/**` are frozen; these are amendments the owner runs, one per setting, checking the Neon
ledger first the way `0011` was applied.

**No App Privacy label change.** Neither setting changes what data is *collected* — only what is
*exposed to other users*. The published-pending label stays correct. If anything, user-controlled
visibility is a point in favour at review.

---

## Owner decision points

These change the design and are yours, not mine. Recommendations given; none block writing the
brief, all block the migration.

1. **User default — public or private?** Recommend **public** (least surprise, keeps discovery).
   Private-by-default is more cautious but hides every existing player until they opt in.
2. **Squad join for private — invite-only now, request-to-join later?** Recommend **invite-only**
   for 13 (reuses CV-77), request-to-join as a later stage.
3. **Member notification on a squad visibility flip?** Recommend **yes, low-key** — members should
   know their squad's exposure changed. Deferrable to stage 3 if it adds weight.
4. **Audit of who changed visibility?** The parked brief asked for it. Recommend a `changed_by` /
   `changed_at` pair on the squad, or skip for MVP and add with the notification.

---

## Staged implementation order

All three target build 13; the stages are implementation sequencing, not separate builds.

```
Stage 1  Manager badge          pure UI, no migration, no dependency — land it first, independently
Stage 2  User public/private    one migration; the visibility predicate + the four surfaces above.
                                Highest privacy value, smallest server change
Stage 3  Squad public/private   one migration; search filter, invite-only join, handle-link page,
                                the roster-never-leaks sweep. The heaviest; do it last so the
                                predicate and test matrix from stage 2 are already proven
```

Each stage is independently shippable and independently reviewable. **Nobody reviews their own
work**, and each stage touches a frozen migration, so the owner is in the loop on stages 2 and 3
regardless.
