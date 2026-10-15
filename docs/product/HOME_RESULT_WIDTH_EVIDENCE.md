Status: awaiting owner visual approval

# Home result card — desktop width

Branch: `codex-new/home-result-wide`, based on `feature/matchday@3c2eb106`.

The empty-upcoming Home now uses the full result-poster treatment instead of the compact
300-pixel thumbnail beside duplicate result text. The existing main column and Your Run rail
remain. At 1440 pixels the poster is **834 pixels wide**, formerly 300 (2.78× wider).
Its original aspect ratio is preserved, not stretched or cropped. This deliberately makes
the card taller as well as wider. With an upcoming match, the secondary compact result strip
is unchanged. Native/phone layout is unchanged.

## Visual evidence

- [Desktop, 1440 × 1800](assets/home-result-wide/desktop.png)
- [Phone, 390 × 844](assets/home-result-wide/phone.png)

Screenshots show the actual locally rendered application and modified Home composition, not
HTML mockups or edited screenshots. This is fictional demo data. For this isolated empty-Home
scenario, the guest fixture temporarily retained completed/settled matches only. Fictional
slugs have no public image endpoint: the image request was intercepted with the existing
real-renderer evidence PNG, `docs/product/result-card-evidence/poster-dark-feed.png`.
Therefore the poster's names, venue and score are illustrative, not a current production match
or a claim of API/image-renderer validation. No server response logic changes in this branch.

Browser checks: desktop poster 834 × 1042.5; phone poster 358 × 447.5; no horizontal page
overflow and no browser page errors at either width. The tall desktop viewport shows the
entire portrait card; a typical laptop will scroll vertically. All temporary fixture and
Metro dependency-path accommodations were restored; the capture helper was removed.

## Validation

- Focused component/cache/wiring tests: 3 files, 8 tests passed.
- Full workspace `pnpm typecheck`: passed.
- Full `pnpm test:release`: collection parity 403 files; **403/403 files, 3,942/3,942
  tests passed** in 229.19 seconds, after the preview-only source changes were restored.
- `git diff --check`: passed.

The wiring regression pins the full-width empty-Home call site and retains the compact
upcoming-match call site; component coverage retains the actionable full poster without
duplicate score-strip copy. Existing privacy, home/away, rating and result behaviour is
unchanged. No installs, deployments, production writes, main edits or merges.

Next owner: owner — approve the visual treatment before integration. Following owner:
Claude OG · medium — review/integrate only after that approval.
