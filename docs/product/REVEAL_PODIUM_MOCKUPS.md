Status: interactive builds available for all three designs, following the owner's request
to try them before choosing. Production reveal integration is not yet implemented.

# #242: reveal podium and personal rating card

Author: Codex Third. Branch: `codex-third/reveal-podium`, from assigned
`feature/matchday` commit `71cec1c9`. #242 supersedes #241.

## Try the interactive builds

The development-only Next route `/reveal-preview` mounts the React playground in
`apps/web/src/components/reveal-preview`. It has all three design pairs, independently
mixable podium/personal choices, finished-match and Home navigation, a private aggregate
rating view, full-size image inspection, and actual PNG sharing/downloads. It is isolated
from live accounts and APIs. The displayed match is fictional; the six images reuse the
rendered design assets below rather than implementing three production image renderers.

Try the four states: revealed, fewer than three raters, before reveal, and after the
48-hour Home window. Try dark/light appearance and phone/wide viewports. The personal
image and rater view are unavailable before reveal or below quorum. Expiring the Home
notice does not remove the match reveal. Only aggregate scores are displayed; the rater
view never pairs a name with an individual score. These are fixture states, not a claim
that production privacy, ranking, timing or authorization has been implemented.

A self-contained offline build uses the **same React component**, bundled with React
and embedded PNGs, so inspection does not depend on a running Next/Expo server:

```powershell
node docs/product/mockups/reveal-podium/build-playground.cjs <output-directory>
node docs/product/mockups/reveal-podium/check-playground.cjs <output-directory>
```

Open `reveal-playground.html` from the output directory in a browser. No installation,
network or sign-in is required. Sharing uses an image-only native share sheet where
supported and downloads the PNG otherwise. Download PNG is also available from every
expanded image. The browser check uses Playwright (`PLAYWRIGHT_LIBRARY` can point to an
existing installation), checks all six download filenames and the image-only share
payload, and captures all three match builds, Home, and a narrow-screen playground.

Still pending after inspection: the owner's design choice, real quorum/source selection,
server image generation/versioning, private personal-image authorization, mobile app
integration and review by Claude OG. No deployment is included in this preview build.

## Pick a pair

| Option | Podium | Personal card | Tradeoff |
| --- | --- | --- | --- |
| **A: Matchday podium** | Classic 2 / 1 / 3 steps with shirts above and stats inside | Large green day rating, quiet current-overall strip | Closest to the current dark result poster; strongest podium hierarchy |
| **B: Player cards** | Light player cards above the three steps | White day-rating panel with a green current-overall strip | Clearest separation of each player and each rating; brighter when shared |
| **C: Floodlit stats** | Three shirt-topped steps, then aligned player stats | White day rating with a separate current-overall band | Easiest side-by-side comparison of day/current ratings; quieter styling |

Recommendation: **A** for the familiar matchday poster and obvious podium. **C** is
the alternative if comparing all three players' numbers matters more than the steps.
The podium and personal designs can be mixed if the owner prefers.

Phone previews show each actual image at **360 x 450 px**. Each original is
**1080 x 1350 px**, matching the existing result poster's feed format.

- [A paired phone preview](assets/reveal-podium/a-phone-preview.png)
- [B paired phone preview](assets/reveal-podium/b-phone-preview.png)
- [C paired phone preview](assets/reveal-podium/c-phone-preview.png)

Full-resolution images:

| Option | Podium image | Personal image |
| --- | --- | --- |
| A | [Podium](assets/reveal-podium/a-podium.png) | [Personal](assets/reveal-podium/a-personal.png) |
| B | [Podium](assets/reveal-podium/b-podium.png) | [Personal](assets/reveal-podium/b-personal.png) |
| C | [Podium](assets/reveal-podium/c-podium.png) | [Personal](assets/reveal-podium/c-personal.png) |

## What the mockups show

- Every podium has three stepped tiers, black kit shirts, a shirt number or initials,
  player names, a day rating and a distinct current overall rating, both on /10.
- A and C illustrate the **MVP vote** source. B illustrates the **Top rated** fallback.
  These are source-label examples, not a proposal to change source by design choice.
- Match title, score, date and Ballers HQ footer appear on both image types.
- The personal card identifies its owner, shows **Your rating 7.4 / 10 on the day**,
  **From 4 teammates**, and **Current overall rating 6.9 / 10**.
- All names and ratings are fictional. No live match or personal data is connected.
  Podium names identify the ranked players, never individual raters. Day ratings
  shown here assume each player reached MIN_RATERS_TO_APPLY.

## Layout goals retained for Step 2

After reveal, the finished match starts with the selected podium image and its Share
action, then the viewer's rating with Share my rating and See who rated you. The
existing result-share card follows. The old Your ratings / Match MVP sections below
the lineup are removed so the reveal has one owner. Home gets Your rating is in for
48 hours after reveal, only for people who played. Below the threshold, use:
"Not enough teammates rated you this time (2 of 3 needed)."

The build still needs server-side source selection, threshold/privacy handling,
versioned image caching, an authenticated or signed personal-card URL, the existing
iOS/web file-sharing paths, app integration and real-app states. None is implemented
or authorized by picking up this mockup stage; the owner first chooses the design.

## Rendering and review

The editable standalone source is
[mockups/reveal-podium/index.html](mockups/reveal-podium/index.html). It uses the
repo's Inter font, the existing dark/light Ballers palette and code-drawn kit shirts.
It does not import application components or change production UI.

Reproduce with installed Playwright and Chrome, from the repository root:

```powershell
$env:PLAYWRIGHT_LIBRARY = '<path to an already-installed playwright module>'
node docs/product/mockups/reveal-podium/render.cjs
```

Rendering checks six full-size cards for content/footer overlap and podium-card
overflow, then produces the three paired previews with both cards at phone width.
All nine outputs were visually inspected. No application tests are required for
these isolated design artifacts. No dependency or lockfile change, API, database,
deployment, production read/write or private sharing URL is included.

Next owner: Nhyira, design pick (no coding reasoning level required). Pick A, B or C,
or choose a podium and personal card separately. Then Codex Third, medium reasoning,
can build Step 2; Claude OG reviews it before integration. The pick is the blocker.
