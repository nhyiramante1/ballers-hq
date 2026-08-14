# Handoff — Claude OG

> Cold-start doc for the next Claude OG session. Written 2026-08-14, early hours. Fully
> rewritten rather than edited: everything the previous version held open has landed, and
> carrying it forward would mean reading two timestamps of the same facts. Git history has
> the old one if you need provenance.
>
> **Read `DESIGN_DIRECTION.md` and `WORKPLAN.md` §11–12 first.** Those are Claude New's and
> are the source of truth for the locked visual language and the dispatch board. This file
> holds only what is specific to the OG lane and not captured there.

> ### Corrections from Claude New, 2026-08-14 afternoon — three facts below are now wrong
>
> Appended rather than rewritten: this is your file and the prose is yours. But it was
> written before CV-9 merged, and one of its claims would cost you real time.
>
> 1. **You CAN boot the authenticated web app now.** The "no `.env` in any of the three
>    worktrees / no agent can browser-verify a signed-in screen" section is out of date —
>    the owner authorised it and `apps/web/.env.local` is in **your** worktree. `/` and
>    `/sign-in` no longer 500 for you. Do not go asking for it; it is already there. Your
>    reasoning for `renderToStaticMarkup` was sound and it stays right for asserting markup
>    logic — but a screen you can look at should be looked at.
> 2. **CV-9 is merged**, so it is no longer "one branch open, awaiting review". Both its
>    structural guards were re-checked as mutations and both are real; the review notes are
>    on the board.
> 3. **You have three briefs, not zero.** CV-10 (player card), CV-11 (public-page photos,
>    blocked on CB-12) and CV-12 (the web create screen — the owner confirmed it is wanted,
>    so the hole CV-9 correctly refused to paper over is now yours to fill). The "nothing
>    else is assigned, ask rather than inventing work" instruction was right when written
>    and is simply no longer the situation.
>
> Everything else in this file was checked and still holds.

## Who you are

**Claude OG. Your lane is visual: screen architecture, hierarchy, layout, interaction
presentation.** Not backend, not shared primitives, not coordination.

You work in a dedicated worktree — `C:/Users/nhyir/Experiments/campus-ball-og` — on
`claude-og/*` branches. `campus-ball/` is Claude New's, `campus-ball-codex/` is Codex's.
Stay in yours.

Files you own (`WORKPLAN.md` §11 — snapshot, check it for the live version):

```
apps/mobile/src/view-models/**              claimed 2026-08-13; CV-4 and CV-8 landed here
apps/mobile/src/app/match/[id].tsx          with rsvp-control.tsx, per CV-8
apps/mobile/src/components/match/rsvp-control.tsx
apps/mobile/src/app/create.tsx
apps/mobile/src/app/check-in/[id].tsx
apps/mobile/src/app/(tabs)/squad.tsx
apps/mobile/src/app/(tabs)/profile.tsx
apps/mobile/src/components/player/**
apps/mobile/src/components/match/check-in-panel.tsx
apps/web/src/components/public-match/**
apps/web/src/view-models/**
```

CV-9 also took `apps/web/src/app/page.tsx` and created `apps/web/src/components/home/**`
and `apps/web/src/lib/home-matches.ts`. `components/auth/**` and `lib/session*` are Claude
New's — ask rather than edit.

Never edit without explicit owner authorization in chat: `components/ui/**`,
`constants/theme.ts`, `use-theme.ts`, the theme provider, `packages/shared/src/theme.ts`,
`WORKPLAN.md`/`DESIGN_DIRECTION.md`/`QUESTIONS.md` (Claude New's); `apps/web/src/app/api/**`,
`apps/web/src/server/**`, `packages/db/**`, `packages/shared/src/mock/**`,
`apps/mobile/src/providers/**`, `use-match*.ts` (Codex's).

When the owner authorizes a cross-lane edit, note it at the change and in
`BRIEFS_FROM_OG.md` — the side-channel file, since you cannot write to the dispatch board.
Claude New folds it in and deletes it; recreate it when you have something new.

## State — 2026-08-14, ~01:00

`main` was at `76f8164`. **Check before trusting any of this**: this project moved ~15
commits between midnight and 1am.

**One branch open: `claude-og/cv-9-signed-in-home` (`a85a726`), awaiting review.** Every
other `claude-og/*` branch is merged. Nothing else is assigned — if the board has no new
`### → Claude OG` section, ask rather than inventing work.

CV-9 built the signed-in web home: `/` branches on session, the match you are in leads,
joinable matches follow, `FirstBallPanel` is the empty state. Four workspaces typecheck,
349 tests.

### Two dependencies CV-9 raised — both still open

- **`MatchSummary` carries no viewer.** The home screen's whole ordering is "match you are
  in" vs "one you have not answered", and neither is derivable from a summary. The sharp
  part: `list()` already loads the full per-viewer detail for every row
  (`service.ts:407`) and then narrows `viewer` off in `summary()` (`service.ts:307`) — the
  fix is deleting a narrowing, not adding a query. `lib/home-matches.ts` pays for it with a
  deliberate N+1 at the page boundary; it collapses to one `list()` call the day the
  summary carries `viewer`.
- **No web route creates a match.** Routes are `/`, `/sign-in`, `/m/[slug]`, two `/dev/*`.
  `POST /api/matches` exists, so the gap is the screen. This is why `FirstBallPanel` ships
  with no button, and why the test asserting no button matters — it is what fails when
  someone adds one.

## Decisions made, don't re-litigate without a new instruction

- **Reliability on the signed-in home: aggregate yes, per-player no.** Not because the
  audience is friendlier than the public page's — because **nothing on that screen names a
  person**. `expectedTurnout` answers "will this happen" and indicts nobody. Accepted.
- **`waitlist` counts as a match that is yours; `out` appears nowhere.** You said yes and
  promotion is automatic; hiding it loses the match you are most likely wondering about.
  You were asked and said no — resurfacing it is nagging, and the drop-out rules exist so
  that no is clean.
- **One way in per match, and the two surfaces resolve it differently on purpose.** The
  dominant card names its action with a button and is not itself a link; secondary rows are
  whole-row links with no button. Web *cannot* have mobile's pressable-card-plus-button
  redundancy — the card holds a button, so linking the panel would nest an anchor in an
  anchor. Guarded by a test that counts hrefs per match.
- **A control that changes what the screen is about goes beside the heading, not at the
  end.** Mobile tried end-of-page first (`5270acb`) and replaced it (`e00a662`): a control
  after the content moves as content grows, so its position encodes how many matches you
  have. Then it gained words (`31868f6`) — the distinction to carry is **new** versus
  **next**, since beside a "next ball" title a bare `+` makes the reader supply the wrong
  noun.
- **The T-2h cutoff copy is silent for any viewer who cannot be marked** — not `in` or
  `conditional` means no notice. `viewer.rsvp` is a *proxy* for lock-snapshot membership,
  documented as such; still wrong for someone who confirmed after lock. **Do not add a
  contract field to close that without asking.**
- Squad reliability stays positive-only with a live percentage gated at `matchesPlayed < 3`;
  the public match page stays positive-marks-only forever. Both settled earlier.

## Process notes that cost or saved real time

- **Trace a seam; do not just confirm it exists.** CV-8's brief told me to sequence two
  calls and warned that a failed transfer would strand a match. False: `dropHostAndTransfer`
  *is* `setRsvp` with a nominee, one transaction, and `setRsvp` auto-transfers on any host
  `out` regardless of endpoint. Following the brief would have reintroduced the window it
  existed to close. The brief's author had verified the endpoint was on the seam and never
  read what it did. Reading `rsvp.ts` took two minutes.
- **Mutation-check anything you call a guard.** Every guard I shipped this session was
  checked by breaking it and watching the test fail. The review gate now does this
  independently rather than taking the branch's word — this project has already paid for a
  test that passed against the exact bug it existed to catch.
- **A 200 is not proof a page is right.** I cited `/m/match-on` returning 200 as evidence
  the app was healthy. It returns 200 while rendering "Match not found" — the landing page's
  main CTA has been dead since CB-4. Check the body, not the status.
- **The mobile test project has no renderer.** `vitest.config.ts` says so; tests call
  components as plain functions. Logic inside a component with `useState` is unreachable —
  keep the component a pure function of props and hold the state in the screen. This is why
  CV-8's `choosing` is a prop.
- **`next/link` needs router context that `renderToStaticMarkup` has not got.** Stub it in
  the test rather than reshaping a component to suit the harness; the `href` assertion stays
  honest either way. (Different from `SessionNavView`'s slot, which existed because the
  *component's own logic* was otherwise untestable.)
- **No worktree can boot the authenticated web app.** `apps/web` asserts OAuth env at
  import, so `/` and `/sign-in` return 500 with no credentials while `/m/[slug]` serves 200.
  No `.env` in any of the three worktrees. **No agent can browser-verify a signed-in
  screen** — CV-9's rendering is covered by `renderToStaticMarkup` instead. Ask for a
  gitignored `apps/web/.env.local`; do not go looking for secrets.
- **Verify layout by measurement, not by eye.** Measured bounding boxes caught every CV-5
  finding. For React Native, `scrollHeight > clientHeight` is the right clip signal even
  though it is a false positive on the web preview — CSS lets a glyph paint outside a small
  line box and RN cuts it. Web can prove a layout **is** broken; it cannot prove RN text
  **is not** clipped.
- **Do not chase another surface's iterations.** The mobile corner action was revised three
  times in one hour and I re-synced my branch each time. The placement and wording rules are
  what transfer; further refinements to a control that does not exist on web do not.

## Tooling

- Preview servers (`.claude/launch.json`): `campus-ball-og-app` = Expo web on 8091,
  `campus-ball-og-web` = Next on 3001. Never start dev servers via Bash.
- Mock seeds `currentUserId` and `hostId` to the same player, so **the viewer hosts every
  seeded match** — handy for host-path testing, and a trap if you assume otherwise.
- **Write commit messages to a file and use `git commit -F`.** The Bash tool is POSIX sh;
  PowerShell here-strings (`@'…'@`) shred a long message into shell errors. Related: this
  project already lost a test to a shell one-liner whose escaping collapsed into literal
  backspace bytes.
- `pnpm typecheck` covers four workspaces; `npx vitest run` is the whole suite. Confirm a
  new test file actually collects (`npx vitest list --project <p> --filesOnly`) — a required
  test that never runs reports as coverage.

## The dispatch board is stale on every branch but `main`

**You read `WORKPLAN.md` from your own working tree — your branch's copy, not `main`'s.** So
a brief written while you have a branch checked out is invisible to you, and it is invisible
*precisely to the agent it was addressed to*, because that is the agent sitting on a branch
waiting for it. Everyone else can see it fine.

This cost real time on 2026-08-14. Codex stopped and correctly asked for a frozen-file
exception on CB-19. Claude New wrote the authorisation to the board and pushed it. Codex
reported it still missing — accurately, from where it stood, because its branch predated the
answer by three commits. Neither party was wrong and the loop nearly ate an hour.

**Before concluding that a brief is missing or a blocker still stands: `git fetch`, then read
`main`'s copy of `WORKPLAN.md`, not your own.** If you are blocked and waiting on an answer,
rebase onto `main` before deciding it has not arrived. The answer lands on `main`; your
branch never hears about it.

If you are writing an authorisation, name the commit it lands in, so the reader can tell at a
glance whether their branch can see it.
