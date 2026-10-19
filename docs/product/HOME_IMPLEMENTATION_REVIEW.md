# Home implementation · #268 · owner-selected option B

Implemented on `codex-og/home-redesign`, incorporating main `a98d20cf` (#269 open-ended matches). Stage 1 mockups remain archived in HOME_REDESIGN_REVIEW.md; the owner chose B in the board's 21:38 handoff.

## Resulting behavior

- Phone: check-in when available → compact rate prompt → existing rating/MVP reveal notice → current/next match and its actions → ONE latest-played artwork → older matches in Recent → Your run.
- Laptop: current/next, one latest-played artwork and Recent in the main column; check-in, rating prompts, squad context and Your run use the existing context rail.
- An older match's newly revealed ratings cannot create another result card or replace the newest played match's artwork. The featured match is omitted from Recent to avoid showing it twice.
- Home history no longer uses the shared recent-window cutoff. The existing list API already returns all visible matches without a server limit, so Home uses that authorized list rather than adding a second endpoint. Four rows initially; Show more appends four each tap; Show less collapses to four; expansion remains available afterward.
- A single-squad Home artwork uses one full-width kit colour and the actual trimmed match title, falling back to the squad name. Off-app named opponents still render as opponents. Disputed scores are withheld; pending scores retain their tag.
- The actual shared feed/story poster keeps the full-time badge in a finite column instead of letting a single squad's 100%-wide column push it off canvas. It uses the title/fallback too. The title participates in the result-card cache fingerprint; renderer namespace is rp6.
- RSVP/share/new-match actions and match-specific timelines are retained. Error/signed-out screens do not expose stale match content. The existing rating notice's score/MVP layout is preserved.

## Participation and #270 integration boundary

Current compatibility guard requires actual check-in or present/late attendance, including vouches in MatchDetail players. A mere RSVP is insufficient. Zero-attendance completed games cannot claim the Home artwork/reveal/rating prompt or break Your run, but remain reachable through compact history. Cancelled matches remain compact history and cannot become the result/reveal.

**#270 is still being implemented by Codex New. This branch does not implement the durable manual not-played/undo state, attendance adjudication, or notification policy.** The reviewer must integrate its authoritative shared eligibility contract before rollout, including explicit not-played matches that still carry historical participation and the distinction between attendance pending and attendance definitively closed with zero participants. The conservative current guard is not a substitute for that contract. No #270 migration is introduced here.

## Validation

- Complete mobile-fast suite: **156 files / 1,308 tests pass**.
- Targeted web poster, poster wrapping, API route, cache version, and real disposable PGlite database suites: **6 files / 48 tests pass**.
- Mobile and web TypeScript checks pass; Next route types generated locally first.
- Test collection parity: **431 files**; git diff --check passes.
- Actual HomeScreen and useMatches rendered through Expo web, with only the MatchApi boundary supplied fictional typed data. This is not the old mockup composition. Eight scene/width checks passed: one result, current before result, visible rating prompt, single-squad title, retained unplayed row, complete history, collapse/re-expand, no page errors. History reaches all 26 rows after six taps at both widths.
- Two additional light-mode Home captures. Real ImageResponse feed/story single-squad renders in dark/light were checked for full badge visibility and title placement.
- Fixed the old date-dependent expiry-test fixture by giving its mock world an explicit clock anchor. The assertion remains intact and now passes. No tests are skipped or weakened.
- Browser phone widths are not physical iOS/Android validation. No dependencies, lockfiles, native configuration, live data, production deployment or EAS publication changed.

## Screenshots

Long captures preserve the 390/1440 widths while expanding height to show composition; `-viewport` files retain 390×844 / 1440×1000. The DEMO disclosure identifies fictional data. These are local real-app browser renders, not live production screenshots.

| Scenario | Phone 390 | Laptop 1440 |
|---|---|---|
| Two squads + open check-in | [View](assets/home-implementation/home-squad-390.png) | [View](assets/home-implementation/home-squad-1440.png) |
| Single squad, title EZ DUB | [View](assets/home-implementation/home-intra-390.png) | [View](assets/home-implementation/home-intra-1440.png) |
| Newer unplayed match, older valid result | [View](assets/home-implementation/home-unplayed-390.png) | [View](assets/home-implementation/home-unplayed-1440.png) |
| 26 older games with expand/collapse | [View](assets/home-implementation/home-history-390.png) | [View](assets/home-implementation/home-history-1440.png) |

Light mode: [phone](assets/home-implementation/home-intra-390-light.png) · [laptop](assets/home-implementation/home-intra-1440-light.png).

Shared image: [feed dark](assets/home-implementation/single-feed-dark.png) · [feed light](assets/home-implementation/single-feed-light.png) · [story dark](assets/home-implementation/single-story-dark.png) · [story light](assets/home-implementation/single-story-light.png).

## Reproduce and review

Start Expo web with EXPO_PUBLIC_MATCH_API=mock, then use `/?homeDesign=implementation&scene=squad`; replace scene with intra, unplayed, or history. This development-only entry chooses fictional guest mode and wraps the real HomeScreen in a fixture MatchApi. Production navigation never selects the preview. Reused local dependency junctions required a temporary Metro watch-folder setting; that local setting is excluded from the commit.

Review priorities: Home result/reveal separation with different match IDs; history visibility under refresh and repeated expand/collapse; title/score disclosure and share-poster cache invalidation; #270 eligibility integration; native device typography and interactions. Do not merge the provisional eligibility guard without reconciling #270.

Next owner: Claude OG (review), Codex New (#270 contract), then Codex OG (integration if needed). Required reasoning: review/integration medium; #270 high. Immediate next action: review the branch/screenshots and reconcile authoritative not-played eligibility. Blocker/approval: #270 contract and cross-review before rollout; separate explicit owner confirmation remains required for main/PR/deployment/publication actions. Feature branch only may be pushed via the authorized safe-push exception. Stop after push.
