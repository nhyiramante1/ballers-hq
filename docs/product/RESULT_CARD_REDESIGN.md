# Result card redesign (#307)

Branch: `codex-new/result-card-redesign`, based on main `1baa4c2f`.
Reviewer: Claude OG, medium reasoning. Push only; no deployment or release.

## Outcome

Home and the server poster retain the owning squad's real crest and name, centre the title and score, show PENDING beneath eligible pending scores, and put venue/date/time in the artwork footer. Kit games retain split colour bands with a darkening gradient and contrast plates for the shirts. Squad-versus-squad and off-app games retain their actual identities.

The owner's follow-up overrides the card's suggestion of equivalent SVG shirts: every shirt here is the exact existing in-app bitmap, not a generic replacement. Home shares the lineup shirt registry; the poster uses the existing server loader to decode byte-identical WebP files losslessly for Satori. Permanent tests compare all six mobile/server file pairs. The match-image route now traces those assets for server packaging. Card cache namespace moves from rp7 to rp8.

A bare MatchSummary can render before detail arrives: optional lineup data is guarded and the owning crest is shown without inventing kit colours. This anticipates the #279 Home-summary change flagged by Claude OG. That merge was not yet present on origin/main at the final fetch; rebase after it lands before integration.

## Real Home, 393 px

These frames render the real Home screen and HomeResultArtwork through React Native Web. Native service boundaries are adapted for a local fixture; shirts and crests are real decoded app assets, not screenshot overlays or replacement drawings. Both themes were checked for runtime errors, title clipping, actual image decoding, owning identity, footer facts, score/pending gates and horizontal score centring (under 1 px deviation). The local fixture clock advances between captures, so displayed minutes can differ.

| Case | Before | After |
| --- | --- | --- |
| kit, light | ![Before kit light](result-card-redesign/home-before-kit-light.png) | ![After kit light](result-card-redesign/home-after-kit-light.png) |
| kit, dark | ![Before kit dark](result-card-redesign/home-before-kit-dark.png) | ![After kit dark](result-card-redesign/home-after-kit-dark.png) |
| pending, light | ![Before pending light](result-card-redesign/home-before-pending-light.png) | ![After pending light](result-card-redesign/home-after-pending-light.png) |
| pending, dark | ![Before pending dark](result-card-redesign/home-before-pending-dark.png) | ![After pending dark](result-card-redesign/home-after-pending-dark.png) |
| no-score, light | ![Before no-score light](result-card-redesign/home-before-no-score-light.png) | ![After no-score light](result-card-redesign/home-after-no-score-light.png) |
| no-score, dark | ![Before no-score dark](result-card-redesign/home-before-no-score-dark.png) | ![After no-score dark](result-card-redesign/home-after-no-score-dark.png) |
| squad, light | ![Before squad light](result-card-redesign/home-before-squad-light.png) | ![After squad light](result-card-redesign/home-after-squad-light.png) |
| squad, dark | ![Before squad dark](result-card-redesign/home-before-squad-dark.png) | ![After squad dark](result-card-redesign/home-after-squad-dark.png) |
| off-app, light | ![Before off-app light](result-card-redesign/home-before-off-app-light.png) | ![After off-app light](result-card-redesign/home-after-off-app-light.png) |
| off-app, dark | ![Before off-app dark](result-card-redesign/home-before-off-app-dark.png) | ![After off-app dark](result-card-redesign/home-after-off-app-dark.png) |

## Real server posters

The actual ResultPoster is rasterised by Next ImageResponse with real font, crest and shirt assets. Phone frames below display the full 1080 x 1120 output at 393 px; matching full-resolution PNGs are stored alongside them. Both themes include kit-final, kit-pending and squad-versus-squad.

| Case | Before | After |
| --- | --- | --- |
| kit, light | ![Before kit light](result-card-redesign/poster-before-kit-light-phone.png) | ![After kit light](result-card-redesign/poster-after-kit-light-phone.png) |
| kit, dark | ![Before kit dark](result-card-redesign/poster-before-kit-dark-phone.png) | ![After kit dark](result-card-redesign/poster-after-kit-dark-phone.png) |
| pending, light | ![Before pending light](result-card-redesign/poster-before-pending-light-phone.png) | ![After pending light](result-card-redesign/poster-after-pending-light-phone.png) |
| pending, dark | ![Before pending dark](result-card-redesign/poster-before-pending-dark-phone.png) | ![After pending dark](result-card-redesign/poster-after-pending-dark-phone.png) |
| squad, light | ![Before squad light](result-card-redesign/poster-before-squad-light-phone.png) | ![After squad light](result-card-redesign/poster-after-squad-light-phone.png) |
| squad, dark | ![Before squad dark](result-card-redesign/poster-before-squad-dark-phone.png) | ![After squad dark](result-card-redesign/poster-after-squad-dark-phone.png) |

## Verification and limits

- Fast suite: 426 files, 3,818 tests passed. The subsequent optional-lineup guard adds one regression; the affected Home suite passed all 13 tests afterward.
- Focused server/mobile/cache and disposable PGlite checks: 5 files, 58 tests passed before that additional guard.
- All four workspace typechecks passed; mobile typecheck also passed after the guard.
- Test collection parity: 484 files passed.
- Real Home browser matrix: 10 cases passed; poster phone verification: 12 before/after frames passed.
- Local iOS production bundle export passed with all six shirt assets included. This is a build check, not a physical-device visual check.
- No production database changes, deployment, EAS update, release, or native dependency/configuration changes. Web asset tracing changed as described above.

Next owner: Claude OG, medium reasoning. Review the branch and rebase onto the pending #279 fix once merged. Physical-device validation and owner publication approval remain required before release.
