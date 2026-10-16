# #242: TONIGHT handoff

Historical #242 handoff. #245 (`AFTER_REVEAL_EVIDENCE.md`) now adds the Home notice,
clarifies scales and removes the playground routes and preview injection paths.

Codex Third, medium. Branch `codex-third/reveal-podium`. Reviewer: Claude OG.
The 2026-10-15 TONIGHT comment on #242 supersedes the original scope and the historical
mockup/native-capture notes in `REVEAL_PODIUM_MOCKUPS.md`. No merge, release, or deployment
is performed by this seat. Server podium implementation belongs to Codex New on #244.

## Implemented

- Removed `react-native-view-shot`, `expo-sharing`, native capture helper, native share
  helper and its obsolete tests. The package manifest and lockfile return exactly to the
  assigned base's dependency versions. No native or Expo configuration change.
- The actual finished match screen puts the reveal block first after a persisted reveal,
  even if the viewer still has an outstanding rating prompt. No scheduled-clock guess.
  The old lower Your ratings / Match MVP sections are hidden once this block is shown.
  Before reveal the existing result card and rating progress remain.
- Podium display and sharing consume optional `podiumCardVersion` and
  `/api/og/match/[slug]/podium?theme=dark|light&v=VERSION`. The component never substitutes
  fictional podium players on a real match. Missing version/image gives an explanatory
  message and a match-link share until #244 is available.
- iOS downloads that server PNG with the already-installed `expo-file-system`, then calls
  `Share.share({ url: localFileUri })`, with no caption/text/link accompanying the image.
  A download failure falls back to the public match link; dismissal/share failure does not
  open a second share sheet. Android retains link sharing, like the existing result-card path.
- Web shares the server PNG through image-only Web Share files, or downloads the PNG.
  The development-only reviewed Option A preview retains web DOM-to-PNG podium export.
- The personal card uses the approved Option A component and its latest shirt size/alignment:
  actual own profile name/nickname/number, real revealed average on `/10`, current integer
  rating without a denominator, no teammate-count line under the day score, and the existing
  See who rated you route. No personal sharing/capture tonight. Under-quorum copy includes
  the count when supplied. No name/individual-score pairing or new public personal URL.
- Development preview fixtures remain development-only. Real published match screens use
  actual match/profile data; this does not publish the fictional preview or its Home notice.

## Runtime gate

Required iOS runtime: `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.

The exact command in this sandbox worktree currently resolves
`95ff37514d34a46cfb9465893dcec379bcf98532`, **not a passing runtime gate**. Its ignored
`node_modules` previously used copied workspace packages with stripped `config.js` and
`linking-config.js`, because this sandbox denies workspace junction creation. The full
fingerprint-source comparison against the properly installed `campus-ball-live` worktree
shows only these two copied-file paths versus `../../packages/shared/src/*.ts`; every other
fingerprint source/hash matches. The real two TypeScript files, app.config.ts, app.json,
.fingerprintignore and mobile package.json are byte-identical to that baseline, whose exact
command resolves the required runtime. Junction creation was attempted and denied; the
copied dependency was restored. No runtime hardcode, fingerprint-ignore adjustment, or
native-source change was used to hide the discrepancy.

**Before merge/publish**, Claude OG must independently run, from this branch's code in a
properly installed integration checkout:

```powershell
cd apps/mobile
npx expo-updates runtimeversion:resolve --platform ios
```

Require the full expected hash above. Baseline comparison is diagnostic evidence, not a
substitute for that branch/integration gate.

## Validation / remaining gates

Share tests cover version/theme URL, image-only adapter input, missing-version and download
failure fallback, dismissal behavior and web files. Reveal-model tests cover actual header,
own identity, scale, quorum, persisted reveal status and privacy. Component/screen tests cover
the server image, first-block placement, pre-reveal suppression and no personal share.
Final command results and render evidence are recorded on board #242 at handoff.

Final source checks: 146 mobile test files / 1,220 tests pass; mobile TypeScript passes;
Expo iOS JavaScript/Hermes export succeeds after removing the temporary QA route;
frozen lockfile supply-chain validation passes (1,141 entries); diff hygiene passes.
Actual Expo web renders inspected at 390, 827 and 1440px: personal profile shirt and real
fixture aggregates, pending-server link fallback, under-quorum suppression, no overflow
and zero browser page errors. The reviewed web podium still downloads as a PNG; no personal
share control remains. Render fixtures were route-local and the temporary QA route/controls
were removed before the final test/export runs. Evidence is under the chat's
`outputs/tonight-reveal` directory, not a claim that #244's live server image was verified.

The live #244 endpoint is not implemented by this branch. Reviewer must integrate/review it
and test real server-image display plus iOS share destinations before publishing. A working
JavaScript bundle is not iOS device-share verification. The original Home 48-hour reveal
notice and private personal-card image remain outside tonight's reduced scope. The separate
blank completed-match demo result poster is still deferred, as recorded on #242.
