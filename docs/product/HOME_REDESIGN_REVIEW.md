# Home redesign review · board #268 · stage 1

Archived proposal: owner selected **B**, with match-title fallback and Show less. See [implementation review](HOME_IMPLEMENTATION_REVIEW.md) for current code and evidence.

Recommendation: **A — result first**, after urgent actions on phone. It matches the owner's proposed order and makes today's finished game easy to find. Choose A or B before production implementation.

These are screenshots of the real Expo app with fictional, typed MatchDetail/MyProfile fixtures. They retain the Floodlit theme, actual app navigation, check-in callout, squad crests, next-match formation card, compact history rows and Your run. They are design previews, not a live rollout.

## The choice

| Option | Phone order | Laptop order |
|---|---|---|
| A · result first | Check-in when open → rate prompt → rating reveal → one latest-played artwork → current/next match → Recent → Your run | Result → current/next → Recent; action prompts and Your run in the existing context rail |
| B · current match first | Same prompts → current/next match → one latest-played artwork → Recent → Your run | Current/next → result → Recent; same context rail |

Both keep older rating announcements compact, so an older reveal cannot create a second large result card. The artwork shows 3:1 in the fictional two-squad example. The single-squad version fills the whole card with one kit colour and spells out FULL TIME / SQUAD GAME.

## Screenshots

Full-content captures preserve 390 px / 1440 px width; their height expands to show the composition. Files ending `-viewport` show the initial 390×844 or 1440×1000 viewport. `-oldest` shows the bottom after all six history taps. All screenshots disclose DEMO · FICTIONAL DATA.

| Scenario | A phone | A laptop | B phone | B laptop |
|---|---|---|---|---|
| Two squads + check-in open | [View](assets/home-redesign/a-squad-390.png) | [View](assets/home-redesign/a-squad-1440.png) | [View](assets/home-redesign/b-squad-390.png) | [View](assets/home-redesign/b-squad-1440.png) |
| Single-squad full time | [View](assets/home-redesign/a-intra-390.png) | [View](assets/home-redesign/a-intra-1440.png) | [View](assets/home-redesign/b-intra-390.png) | [View](assets/home-redesign/b-intra-1440.png) |
| Newer unplayed game + older played result | [View](assets/home-redesign/a-unplayed-390.png) | [View](assets/home-redesign/a-unplayed-1440.png) | [View](assets/home-redesign/b-unplayed-390.png) | [View](assets/home-redesign/b-unplayed-1440.png) |
| 26 older matches | [View](assets/home-redesign/a-history-390.png) | [View](assets/home-redesign/a-history-1440.png) | [View](assets/home-redesign/b-history-390.png) | [View](assets/home-redesign/b-history-1440.png) |

Light mode: [phone](assets/home-redesign/a-intra-390-light.png) · [laptop](assets/home-redesign/a-intra-1440-light.png).

## Scope and validation

- Preview entry is dev-only: open `/?homeDesign=a&scene=squad` or `homeDesign=b`. Scenes: `squad`, `intra`, `unplayed`, `history`. It automatically chooses fictional guest mode. Preview actions display a local notice; no match/account writes or production poster endpoint are used.
- Native components are rendered through Expo web; this is browser validation at phone/laptop widths, not an iOS/Android device validation.
- Existing production Home selectors, result-poster endpoint, backend, pagination and match semantics have not been implemented or changed in this stage. The proposed result artwork is a native component composition in the preview.
- The unplayed example is an explicit two-registered/no-attendees fixture with a compact Not played row. It has no artwork/reveal/podium. This demonstrates the desired presentation; authoritative production classification must use Codex New's #270 contract. Do not infer that all completed matches with delayed attendance are unplayed.
- Show more appends four local fixture rows per tap. Six taps retain all 26 unique older matches and reach past-25. Production data fetching/pagination remains step 2.
- Mobile TypeScript check passes. Browser checks pass for 16 option × scene × width combinations: exactly one result artwork, visible full-time copy, one-squad identity, unplayed row, retained history, no page errors, and result within viewport width. Two additional light-mode captures were visually checked.
- Existing Home/session regression suites: 64 pass, one expiry-screen assertion fails. The same assertion fails against the unmodified e47e87b0 Home/provider source (11 pass / 1 fail), so this is baseline behavior. The fixture is anchored before fake timers move the clock to October 17. No test was weakened; do not describe the entire suite as green.
- Local dependencies reuse an installed tree via junctions. A temporary Metro watch-folder setting was used for that local tree and is excluded from the commit. No package, lockfile or native config changes ship.

## Handoff

Next owner: owner, then Codex OG (implementation) / Claude OG (review). Required reasoning: owner choice low; implementation/review medium. Immediate next action: choose A or B, then implement production selectors/history/artwork and integrate #270 semantics. Blocker/approval: owner layout choice before step 2; separate owner confirmation for main/PR/publication actions. Feature-branch push uses the explicitly allowed safe-push exception. Nothing here activates the redesign in the live app.

## Reproduce

Start Expo web in guest/mock mode (`EXPO_PUBLIC_MATCH_API=mock`, port 8136), then open:

- `http://127.0.0.1:8136/?homeDesign=a&scene=squad`
- `http://127.0.0.1:8136/?homeDesign=b&scene=squad`
- Replace `scene=squad` with `intra`, `unplayed`, or `history`.
- Use 390×844 and 1440×1000 browser viewports. The actual theme toggle switches light/dark.

Run mobile typecheck, then the existing regression selection:

```text
node node_modules/vitest/vitest.mjs run --project=mobile-fast apps/mobile/src/view-models/home-result-banner.test.ts apps/mobile/src/view-models/home-reveal.test.ts apps/mobile/src/view-models/experience-session.test.ts apps/mobile/src/screen-tests/home-reveal.test.tsx
```

Result: 64 passed, 1 baseline failure (`actual Home after reveal > hides the notice at expiry but keeps the result poster`). The original Home and provider were temporarily restored for baseline comparison and then the preview edits restored; baseline screen suite: 11 passed, same 1 failed. Initial sandbox-only collection errors were filesystem EPERM; the runs above used the normal local runtime outside that sandbox.
