# Design direction: Floodlit

> Cold-start handoff for future design agents. Read this before changing either
> frontend. This document distinguishes settled direction from decisions that are
> still open; do not treat the current screen layouts as approved design.

## Status

- **Visual direction:** locked
- **Palette:** locked for both light and dark modes
- **Current screen composition:** mobile home and match detail are laid out per the
  resolved structural decisions below; every other screen is still provisional
- **Product behavior and data semantics:** preserve while redesigning
- **Primary locale:** Calvin University, Grand Rapids, Michigan
- **Display timezone:** `America/Detroit`
- **Display locale:** `en-US`

The existing UI was useful for proving the functional flows, but it is not the
quality bar. The owner described it as an eyesore and did not complete a thorough
visual testing pass. A future Claude design pass should freely rethink hierarchy,
composition, spacing, and interaction presentation while retaining the working
behavior and the constraints below.

## The product truth

This is not primarily a scheduling app. It is a trust and credible-commitment tool
for pickup football. The core promise is:

> **The count must be true.**

The loop is: call a ball, collect honest RSVPs, cross the threshold, announce
**MATCH IS ON**, then share and check in. The UI should make the answer to “is this
actually happening?” obvious at a glance.

Product hierarchy:

1. Confirmed players are the strongest signal.
2. Guests are shown separately; they must not silently inflate verified commitment.
3. Likely turnout is secondary evidence, not the headline count.
4. Conditional RSVPs are first-class information, not an awkward edge case.
5. Required roles and missing equipment can prevent a match from being truly ready.
6. Late is not the same as a no-show.
7. Reliability and player traits should feel like football banter or a player card,
   not workplace surveillance or punishment.

Copy should be direct football language. Avoid generic SaaS language such as
“events,” “users,” “workflow,” or “dashboard” when a natural football term exists.

## Locked visual concept

The chosen scheme is **Floodlit**: night football under lights.

- The room is a neutral near-black or cool pale neutral, not a wall of pitch green.
- Green is the live/action accent. It should feel illuminated, not fluorescent.
- Amber communicates risk, incompleteness, or a meaningful warning.
- Red is reserved for danger, cancellation, or destructive actions.
- Surfaces separate mainly through lightness steps. Borders remain deliberately
  subtle and should not turn every element into a chunky outlined box.
- The interface should feel specific to people who play football, not like a generic
  app with a ball icon added afterward.
- Scoreboard-scale numbers, jersey-number cues, accurate pitch geometry, and
  kit-patch-like badges are appropriate. Decorative sports clichés are not.

The earlier saturated lime/pitch-green direction is rejected. Do not revive it as
the dominant background or hand-tune a second palette.

## Token ownership

The canonical web colors are authored in OKLCH in
`apps/web/src/app/globals.css`. React Native cannot parse OKLCH, so
`packages/shared/src/theme.ts` contains computed sRGB hex equivalents.

**Rule:** tune a color in the canonical OKLCH source, then rederive its mobile hex.
Never hand-nudge the web and mobile values independently.

### Dark

| Role | Hex |
| --- | --- |
| Ground | `#0f1612` |
| Panel | `#242e29` |
| Raised panel | `#35403b` |
| Foreground | `#eef3f0` |
| Muted foreground | `#9ba8a1` |
| Divider | `#2a312d` |
| Border | `#404743` |
| Primary | `#77d787` |
| On primary | `#0f1612` |
| Warning | `#f9b64f` |
| On warning | `#0f1612` |
| Danger | `#ea6a64` |
| On danger | `#0f1612` |

### Light

| Role | Hex |
| --- | --- |
| Ground | `#eaf0ed` |
| Panel | `#ffffff` |
| Raised panel | `#e1e8e4` |
| Foreground | `#16221d` |
| Muted foreground | `#596760` |
| Divider | `#d9dedb` |
| Border | `#a0a8a4` |
| Primary | `#1d7635` |
| On primary | `#fafdfb` |
| Warning | `#975800` |
| On warning | `#fefbf9` |
| Danger | `#b63132` |
| On danger | `#fefbf9` |

Both modes are designed. Light mode is not an auto-generated afterthought.

## Accessibility invariants

`packages/shared/src/theme.test.ts` is the contract, not a snapshot of arbitrary
values. Any palette adjustment must leave these tests intact:

- body text reaches at least 7:1 on ground, panel, and raised surfaces;
- muted text reaches at least 4.5:1;
- every accent has a mandatory `on*` partner reaching at least 4.5:1;
- ground, panel, and raised panel remain visibly distinct by their own values;
- status is always communicated by a word as well as a hue;
- keyboard focus remains clearly visible;
- reduced-motion preferences are respected.

Subtle borders around 1.9:1 are intentional. Do not force border contrast upward
until every panel resembles a wireframe; the surface step carries the boundary.

## Type, spacing, and shape

Shared primitives live in `packages/shared/src/theme.ts`.

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64
- Radius scale: 8, 12, 18, pill
- Type scale: scoreboard 64, title 36, section 24, body 16, label 13,
  caption 11
- Counts, scores, and changing numeric values use tabular figures.
- Small labels may be uppercase and widely tracked, but paragraphs should not be.
- Restraint matters: avoid excessive pills, gradients, glass, shadows, and motion.

Mobile web content is intentionally phone-shaped and capped at 460 px. An 800 px
wide stretched phone layout reads as unfinished. Native and web should share the
same language without pretending they are the same platform.

## Existing identity components worth preserving

- `apps/web/src/components/brand/ball-mark.tsx` is a minimal football mark that
  survives small sizes. It is not a generic circle.
- `apps/web/src/components/brand/pitch-backdrop.tsx` uses regulation pitch
  proportions. Keep football geometry credible; players notice incorrect markings.
- `apps/web/src/components/ui/surfaces.tsx` establishes the surface, status, and
  count semantics. Its current layout is not sacred, but those semantics are.
- `apps/web/src/components/ui/button.tsx` pairs every action color with its tested
  on-color.
- `/dev/themes` on web and `/dev/design-system` on mobile are the current specimen
  routes. Use them to inspect tokens and primitives, not as proof that application
  screens are finished.

## Content and display rules

- Never expose raw ISO timestamps to a person. Show ordinary local time such as
  `Thursday, 7:00 PM` or `Aug 13 at 7:00 PM`, formatted in `America/Detroit` with
  `en-US`. ISO remains appropriate only in APIs, storage, and diagnostics.
- The strongest match state should be plain language: **MATCH IS ON**.
- A count must say what it counts. Do not visually merge verified players, guests,
  and predicted attendance into one authoritative number.
- Do not use color alone to communicate locked, at-risk, cancelled, missing, late,
  or confirmed states.
- Do not invent player, venue, or attendance data merely to fill a layout.
- The Snapchat group remains a major acquisition/distribution surface. Share output
  should be image-first, glanceable, and useful outside the app.

## Explicitly not approved

The following qualities in the current or earlier UI are not design constraints:

- a conventional card-list/dashboard composition;
- plain-HTML-looking stacks with weak hierarchy;
- every section boxed and bordered;
- large empty areas without deliberate rhythm;
- an entire interface washed in green;
- decorative amber where nothing is at risk;
- generic football imagery or inaccurate pitch markings;
- tiny ISO-like date/time strings;
- color-only statuses;
- desktop layouts that are simply a stretched mobile column.

## Structural decisions (resolved 2026-08-12)

1. **Home composition — dominant hero, resolved.** The next match owns the screen:
   full status, venue, scoreboard-scale count, required-role blocker, and the primary
   actions. Every other match demotes to a single-line compact row (venue, kickoff,
   confirmed count, status pill) under "Also coming up" — same information class as
   the hero, deliberately less visual weight, because the product only ever has one
   immediate question. Implemented on mobile home
   (`apps/mobile/src/app/(tabs)/index.tsx`) via a new
   `apps/mobile/src/components/ui/match-row-compact.tsx`, which shares the hero's
   `kickoffLabel` formatter rather than re-deriving it.
2. **Match composition — pinned header, resolved.** Status pill and the count strip
   stay on screen; venue name, countdown, RSVP, roles, roster, and check-in scroll
   beneath. The pinned block is kept deliberately small — just the pill, a back
   control, and counts — because every pinned pixel is vertical space every screen
   pays permanently. `apps/mobile/src/components/ui/screen.tsx` gained a
   `pinnedHeader` prop that renders as a sibling of the `ScrollView`, not inside it,
   so it is structurally fixed rather than merely styled to look that way. Wired into
   `apps/mobile/src/app/match/[id].tsx`.
3. **Theme control — mechanism built, toggle deliberately withheld.** The persisted,
   user-overridable preference now exists: `apps/mobile/src/lib/theme-store.ts` defines
   an async `ThemeStore` seam, `providers/theme-preference-provider.tsx` resolves
   preference + OS scheme into a mode, and `use-theme.ts` reads it instead of
   hard-returning dark. Default is still `dark`, so behaviour is unchanged.

   **No toggle is exposed yet**, because native has no storage package installed and
   falls back to a session-only store — a control that forgets across restarts is the
   half-wired toggle this document already rules out. When native storage installs,
   swap the fallback in `createDefaultThemeStore` and the toggle becomes a UI task.

   Whoever ships that toggle must also flip the document canvas: `html`/`body`/`#root`
   are pinned dark, which is invisible while the app is dark-only and becomes a
   dark gutter beside the phone column the moment light mode is reachable.
4. **Desktop web composition — confirmed, no change needed.** Public match pages stay
   a focused poster-like column; the public match page is a cold Snap-link landing
   surface, not a place extra desktop width earns its keep. `apps/web/src/app/page.tsx`
   and `apps/web/src/app/m/[slug]/page.tsx` already match this and were left as-is.

Not yet touched by this pass: mobile create/check-in/squad/profile screens, and the
web public match page's internal hierarchy. Same open-decision process applies before
reworking those.

## Brief for a cold design agent

1. Read this file, `PLAN.md`, and the relevant task in `WORKPLAN.md`.
2. Inspect both modes on `/dev/themes` and the primitives on `/dev/design-system`.
3. Do not reopen palette selection unless the owner explicitly asks. The next job is
   hierarchy, layout, interaction presentation, and polish.
4. Inventory every working action before redesigning a screen. Preserve navigation,
   loading, empty, error, disabled, RSVP, role, share, guest, and check-in behavior.
5. Design the home and match screens as a system, decide the two structural questions
   above, and record the rationale in this document.
6. Verify at a phone viewport and a desktop viewport, in dark and light, with long
   names, empty states, error states, and a nearly-full roster.
7. Run typechecks and tests. A prettier flow that breaks product semantics is not a
   completed design pass.

## Two-Claude coordination

If two Claude subscriptions work concurrently, do not ask both agents to “overhaul
the UI.” Give each a named branch and non-overlapping ownership before either edits:

- **Design lead:** screen architecture, hierarchy, shared visual grammar, and the
  open decisions above.
- **Implementation/review agent:** a declared set of screens after the architecture
  lands, or visual/accessibility QA without editing the lead's active files.

Keep a short ownership table in `WORKPLAN.md` while both are active. Shared token and
primitive files should have one owner at a time. Merge the foundation before splitting
screen implementation; otherwise two attractive but incompatible systems will emerge.

## Implementation snapshot (2026-08-12)

Floodlit was selected and implemented in commits `4855dba` and `d7c56d0`, followed
by identity and token repairs in `e1807ff` and locale/time fixes in `80900a0` and
`8b80074`. Functional work continued afterward. Treat commit IDs as provenance, not
as a request to restore those exact screen layouts.

The first layout pass against the structural decisions above (dominant home hero,
pinned match header) landed the same day: `apps/mobile/src/components/ui/screen.tsx`
gained `pinnedHeader`, `apps/mobile/src/components/ui/match-row-compact.tsx` is new,
and `(tabs)/index.tsx` / `match/[id].tsx` were restructured to use them. `pnpm test`
(129 tests) and workspace typecheck are clean; verified via Expo web at a 375×812
viewport. Mobile lint could not run in that environment due to a pre-existing pnpm
store mismatch unrelated to this change.


## Single sources of truth: grep the value, not the name (2026-08-14)

Four times now this project has shipped a rule that existed in one place and *also* in
two or three others: the reliability predicate declared three times, the reminder offset
written out beside a shared module with no importers, the zoned wall-time conversion in
three copies, and the URL scheme hardcoded in the one control a stranger taps.

**Every one was found by grepping the literal value. None was found by grepping the
constant's name** — by definition, the copies do not mention it.

So: introducing a constant as a single source of truth is the *beginning* of the job, not
the end. The sweep that proves it has to search for what the value **is**, across the whole
repository rather than the file types you expect it in. Claude OG got this wrong twice
inside a single task — first restricting a sweep to `ts/tsx/json`, so a dotfile could not
match, then excluding `config.ts:` to cut noise, which silently swallowed `app.config.ts`.
Both places that actually mattered were outside where the constant lives.

The cost is asymmetric, which is why this is a rule rather than a preference. A missed copy
in a test fails loudly. A missed copy in `.env.example` tells a human to register a
permanent identifier under the wrong name, and nothing imports that file, so nothing ever
goes red.

## Check what the project asserts before answering from general knowledge (2026-08-14)

Claude OG told the owner that a `*.vercel.app` URL "works fine" for Apple's domain
association, with more confidence than the claim deserved — Apple verifies by fetching from
the domain and public-suffix hosts are not reliably accepted. It stopped mattering only
because `SITE_URL` already declared `nhyiramante.com`, which had not been read at the time.

**The answer was in the repository and the question was answered from general knowledge
instead.** They raised it themselves, which is why it is here rather than lost.

The rule that generalises: when an infrastructure or configuration question comes up, read
what the project already asserts before reaching for what is usually true. This codebase has
now been bitten from both directions — a value duplicated because nobody grepped for it, and
a value ignored because nobody read it. Both cost the same thing, which is a decision made
against a fact that was already written down.
