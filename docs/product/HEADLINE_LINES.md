# Result headlines and full-width titles (#305, moved from #278)

Branch `codex-new/headline-lines`, based on current main `77445c5e` (includes #301, #280 and #302).
Next reviewer: Claude OG, medium reasoning. Feature-branch push only; no publication.

## Copy and stages

The pure catalog in `apps/web/src/server/match/result-card-headlines.ts` has 48 factual templates. Situations include four-goal-or-greater wins, one-goal wins, clean sheets, high-scoring and goalless draws, walkovers, large/small turnout, titled squad-only matches, off-app opponents, ordinary/joint MVPs, an MVP on the losing side, and a revealed 95-100 day rating. There are also positive rating-rise and same-side top-rated-trio lines.

No comeback, late winner, time-of-day, or crowd claim is inferred from a final score. Negative rating changes never become copy about a named player. Names/venues are bounded with an ellipsis where necessary; generated headline strings are limited to 90 characters in the tested situations, and the feed font scales down for longer copy. No em dashes were added.

The selected public headline carries `stage`, `templateId` and `text`:

1. `template`: no usable score or notable revealed rating fact. Uses attendance, venue or the squad-only match title. Ratings-open copy never sees a hidden MVP/highlight.
2. `score`: a reported pending/final score, or an undisputed final walkover. A null/disputed card score is authoritative, so a stale result cannot resurrect its numeric score.
3. `ratings`: only after the persisted reveal gate, with a public qualifying MVP or highlight. A displayed 95+ day rating leads; an identified losing-side MVP is supported. A high engine score does not substitute for a missing day rating.

The loader's existing public-profile, suspension, participant-block and minimum-rater checks remain in place. A positive rating rise requires at least five whole engine-rating points. A top-rated trio requires three public, qualifying, unblocked candidates on the same known side, with no tie at the third/fourth boundary. This is described as the **top three rating spots**, not a fabricated sweep of the vote-based podium. An unknown player side never produces a losing-side or trio claim. Joint voted MVPs remain joint; an excluded voted winner is not replaced with the rating runner-up.

`resultCardVersion` now uses renderer namespace `rp7` and hashes the selected headline/stage as well as the existing public card data and metadata. Actual template-to-score-to-ratings transitions invalidate the version. The renderer uses the same selected headline as the version. No schema or contract migration was added.

## Determinism and no-repeat rule

Each template pair belongs to two disjoint pools. The **card-owning squad** (`matches.squadId`) gets an ordinal among its renderable match cards, ordered by kickoff and match ID. Adjacent cards alternate pools; a deterministic match-ID hash selects within the eligible half-pool. Every situation has options in both halves. Thus adjacent cards cannot reuse the same template, even when the prior card's score/reveal changes its stage. Distinct wording in the pools also avoids identical adjacent output text.

One aggregate distinct-match query computes the ordinal. It uses the same non-cancelled/attendance-evidence eligibility as the card loader, rather than loading or recursively rendering historical cards. Multiple player rows do not increment the rank twice. This is ownership history, not a promise to alternate every appearance as an away opponent on another squad's separately owned card.

Ordinary repeat reads are stable; adding/cancelling/backfilling a historical renderable match can change the ordinal. That changes the version too, rather than silently reusing an immutable URL for different copy. No random state, external model, storage write or production data operation is involved.

## Layout

- A crest-only poster stacks crest, full-width one-line title and the full-time badge, with no overlap. The title is no longer constrained to a 350px half-column.
- Scored squad-only posters retain both kit-colour halves, side labels and score, with a separate full-width title row. The requested example is Black 9-9 White, titled "Jama Boys vs Black Stars".
- Home artwork gives a single-squad title its own full-width, single-line shrinking text row. A usable squad-only score displays both lineup kit colours and names. Without a score it retains the squad crest. Real opponent artwork retains its two identities.
- Feed posters retain the 1080x1120 canvas, reserving space for a two-line match report so the footer remains visible. Story remains 1080x1920. PNG inspection caught and corrected both the crest badge overlap and the two-line feed-footer clipping.

## Verification and evidence

- Focused tests: 6 files / 74 tests passed, including the real image renderer and disposable PGlite database.
- Full fast suite: 425 files / 3,793 tests passed.
- All four workspace typechecks passed. Collection parity: 483 files.
- Unit cases cover each requested situation, deterministic selection, 2,000 adjacent stage-changing choices, disjoint pools, the hidden-ratings gate, authoritative missing/disputed score, off-app score direction, and copy length.
- Database verification covers actual history ordinals, no-repeat selection, stage/version changes through score and reveal, and stable repeat reads. Existing attendance, result, service summary/detail and real PNG/cache-header tests also pass.
- Five actual `ImageResponse` poster scenarios were rendered in light/dark: crest-only long title, 9-9 kit halves, near-perfect MVP, narrow pending result, and goalless draw. All ten were also loaded as the real PNG in a 393px browser viewport.
- Actual Home screen fixture checks passed all eight combinations: 360/393px, light/dark, crest/no-score and scored kit halves. Assertions verify full-width title, one visible line, no horizontal clipping, correct score/side labels, and no console/runtime errors. Representative 393px frames are included.

Render data is local illustrative fixture data, not a claim about a production match. The Home harness stubs routing/native boundaries and the remote share-poster image; Home artwork itself is the real component. Poster evidence uses the real server renderer and assets. No physical-device validation, production database access, deployment, EAS publish, or native configuration/dependency change was performed.

### Phone-width posters

![Crest light](headline-lines/crest-light-phone.png)
![Crest dark](headline-lines/crest-dark-phone.png)
![Kit halves light](headline-lines/kits-light-phone.png)
![Kit halves dark](headline-lines/kits-dark-phone.png)
![Revealed MVP light](headline-lines/near-perfect-light-phone.png)
![Revealed MVP dark](headline-lines/near-perfect-dark-phone.png)
![Narrow pending result light](headline-lines/narrow-light-phone.png)
![Narrow pending result dark](headline-lines/narrow-dark-phone.png)
![Goalless light](headline-lines/goalless-light-phone.png)
![Goalless dark](headline-lines/goalless-dark-phone.png)

### Home at 393px

![Home scored light](headline-lines/home-score-light-393.png)
![Home scored dark](headline-lines/home-score-dark-393.png)
![Home crest light](headline-lines/home-no-score-light-393.png)
![Home crest dark](headline-lines/home-no-score-dark-393.png)

The full-resolution poster PNGs sit beside the phone-width versions. Regenerate them with `HEADLINE_EVIDENCE_DIR` set before running `ResultPoster.test.tsx`.

Handoff: Claude OG reviews at medium reasoning. Owner approval and native/device validation are required before publishing.
