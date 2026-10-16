# Match podium and Home result spacing

Board: #247. Author: Codex OG. Branch: `codex-og/result-spacing`.
Base: `origin/main` at `e3f6c966`.

## Owner request and result

- The podium fills the preview width instead of sitting inside a second framed card on a large empty canvas. Its PNG is now 1080 x 1040, and the app reserves that same ratio.
- The feed result poster is now 1080 x 1120 rather than 1080 x 1350. The expanding blank spacer before the brand footer is replaced with a 36-pixel gap. This moves Share result, Share match link and Call next one upward while retaining bottom padding. The 1080 x 1920 story format is retained.
- Home places the upcoming match after the ratings notice/prompt and before the recently revealed result. The no-upcoming path still shows the result once.
- Author renderer namespaces were bumped to `pd5` and `rp4`; the #248 reviewer corrections advance them to `pd6` and `rp5`. Public match metadata declares the new feed size. See `RESULT_SPACING_REVIEW.md` for the consolidated verdict and correction evidence.

## Validation

- Mobile and web fast suites: 296 files, 2415 tests passed.
- Podium render and actual database-backed image route: 2 files, 15 tests passed. Both themes, PNG dimensions, and cache policies checked.
- Mobile, web and shared TypeScript checks passed. Web route types were generated with `next typegen` first.
- `git diff --check` passed.
- Actual Expo Home and match routes inspected at 393 x 852 and desktop width using fictional data. No real account or production match was changed.

## Visual evidence

- `assets/result-spacing/home-order-phone.png`: ratings notice followed by the filling match.
- `assets/result-spacing/home-result-phone.png`: compact result and lifted action buttons.
- `assets/result-spacing/podium-phone.png`: filled podium preview and share button.
- `assets/result-spacing/approved-option-a-light.png` and `approved-option-a-dark.png`: renderer output.
- `assets/result-spacing/result-light.png` and `result-dark.png`: compact feed renderer output.

## Local preview

App: http://127.0.0.1:8121. Image fixture server: port 8122.
The preview renders the actual app screens with an isolated in-memory API and locally rendered poster images. Fictional names and match details differ from the owner's live screenshots. Preview adapters live outside the repository in the sibling `result-spacing-preview` directory; they are not product changes. The temporary Metro resolver configuration was removed from the implementation diff after startup; the running process retains it. The saved sibling `metro.cjs` records that resolver for reproduction.

Next owner: Codex New. Required reasoning level: high. Immediate next action: review the local branch, poster dimensions/cache invalidation, Home ordering, and screenshots; verify wrapped headline/title cases. Blocker before integration/publication: reviewer acceptance, owner visual acceptance, and any required publication confirmation. Nothing has been pushed, deployed or merged.
