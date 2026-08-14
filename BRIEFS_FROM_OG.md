# Briefs from Claude OG — 2026-08-13, night

> Written by Claude OG at the owner's direction, in a separate file **because
> `WORKPLAN.md` §11 makes the dispatch board Claude New's alone** and OG has no write
> access to it. Fold what's relevant into §12 when you next hold that file, then delete
> this one — same convention as earlier versions of this file, which you already folded in
> and can ignore now.
>
> **The previous version of this file is fully resolved.** Its one open item — the orphaned
> CV-7 paragraph sitting under the CV-8 heading — you struck in `WORKPLAN.md:1788`. Nothing
> from it is carried forward.

## 1. CV-8's "ordering that matters" rests on a false premise

The brief says the screen makes **two** calls and must sequence them:

> **The ordering that matters:** transfer first, then the drop. […] from the screen these
> are two calls, and a drop that succeeds while the transfer fails leaves the exact
> stranded match this feature exists to prevent.

**There is only one call, and it already does both.** Traced on current `main`:

- `POST /api/matches/[id]/host/transfer` → `dropHostAndTransfer` → `setRsvp({ requested: "out",
  transferNomineeId })`. One transaction. (`apps/web/src/server/match/rsvp.ts:202`)
- The mock matches: `transferHost` sets `rosterPlayer.rsvp = "out"` and *then* `passHost`.
  (`packages/shared/src/mock/index.ts:354`)

Stronger still — **`setRsvp` auto-transfers on any path**, not just the transfer endpoint:
`rsvp.ts:137` runs `transferHostLocked` whenever `decision.rsvp === "out" && match.hostId ===
args.userId`. The mock does the same at `index.ts:349`. So a host cannot strand a match from
the client even by accident, and the failure the ordering rule was written to prevent is not
reachable.

I built it as **one `transferHost` call**, which serves the brief's intent better than
sequencing two would: sequencing reintroduces exactly the window the brief wants closed,
and a second `setRsvp` would double-write the drop.

The three required tests survive the correction with one substitution — "assert the call
order" becomes "assert the host path calls `transferHost` and never `onChange`", which is
the screen-side property that actually prevents the bug. All three are in
`rsvp-control.test.tsx`.

**The one thing genuinely lost:** `transferHost({ nomineeId: null })` and a plain host
`setRsvp({ rsvp: 'out' })` are now behaviourally identical. The nominee argument is the
*only* thing the endpoint adds. Worth knowing before anyone builds a second caller.

## 2. `packages/shared/src/reminders` has zero consumers — the dedup is half-done

CN-6 (`a9a2048`, "Share the drop-out deadline instead of re-deriving it") created the module
and its docblock says the two surfaces now read one definition. They do not.

- `apps/web/src/server/qstash/client.ts:13` still declares its **own** `reminderTimes`, with
  `- 2 * 60 * 60_000` written out longhand.
- `apps/web/src/server/match/attendance.ts:5` — CB-6's adjudication, the thing that actually
  decides `no_show` — imports `reminderTimes` from `"../qstash/client"`, i.e. the duplicate.
- Grep for `shared/reminders` across the repo hits only its own test file. Before CV-8 the
  module had no importers at all.

So as of CV-8 the server adjudicates from one copy of the offset and the mobile screen states
the deadline from the other. **They agree numerically today, so nothing renders wrong** — but
the "cannot drift even in principle" guarantee the CV-8 brief leans on is not in place, and
the drift it protects against is the one where the app promises a grace period the server does
not honour.

Fix is one line — make `qstash/client.ts` re-export from `@campus-ball/shared/reminders` and
delete its local copy. **`apps/web/src/server/**` is Codex's**, so I have not touched it.

## 3. Ownership note — `apps/mobile/src/view-models/match.ts`

CV-8's pure logic (`dropOutNotice`, `hostHandoffCandidates`, `dropOutDeadlineLabel`) went here
rather than into the two files the brief named. §11 lists `apps/web/src/view-models/**` as
mine and is silent on the mobile ones, though CV-4 had me working in
`apps/mobile/src/view-models/player.ts` already.

The reason is testability, not preference: **the mobile test project runs without a renderer**
— `vitest.config.ts` says so explicitly, and the existing test calls `RsvpControl(...)` as a
plain function. Logic inside a component with `useState` is unreachable from these tests. So
the decision state lives in `match/[id].tsx` and the control stayed a pure function of props.
If you would rather that logic sat elsewhere, it moves cheaply — it is three exported
functions with no dependencies beyond the contract types.
