Status: owner selected B, Matchday poster

# Shareable match result card: design directions

This is step 1 only. It contains three rendered directions in the app's exact Floodlit light and dark tokens, at 1080×1350 for feeds and group-chat previews and 1080×1920 for stories. No route, share button, server renderer, schema, or production behavior changes in this branch.

All directions use the same sample public match payload so the choice is about hierarchy and tone:

- Riverside FC 3, Eastside United 2
- Saturday, 10 October 2026 at Huizenga Tennis & Track
- 18 attendees
- MVP: Maya Brooks, 2 goals and 1 assist
- revealed ratings: Kwame Boateng 9.1, Riley Chen 8.7, Maya Brooks 8.5
- Ballers HQ and ball.nhyiramante.com

The crests are the existing two-layer lion and eagle assets, painted with existing crest palette values and the same neutral plate rule as `SquadCrestMark`.

## A. Floodlit scoreboard

The closest extension of the app itself. The score and squad identities are immediate, followed by three compact highlight cards. This is the safest direction for variable data and likely the cheapest to implement in `ImageResponse`.

- Strength: clearest at small group-chat preview sizes.
- Tradeoff: feels like a polished product surface more than a collectible match poster.

## B. Matchday poster

Squad colors own the top half, with a bold editorial result line and only the two strongest player stories below. It has the most energy in a group chat and makes the matchup feel like an event.

- Strength: strongest identity and sharing impulse.
- Tradeoff: needs careful contrast rules for arbitrary crest colors and longer squad names.

## C. Clubhouse bulletin

A framed match report inspired by a club noticeboard or sports back page. The score stays prominent, while MVP and revealed rankings get more room and context.

- Strength: best home for MVP, attendance, and a longer post-match story.
- Tradeoff: densest direction; smallest preview text needs the most ruthless truncation.

## Privacy and data rules for step 2

- Render only fields already visible on the public match page.
- Include a player rating only after the existing reveal boundary and only when that player has not opted out.
- Omit the MVP block until #203 supplies a public, settled result. The layout must collapse cleanly rather than showing a placeholder.
- Omit any absent crest honestly, using the existing initials fallback.
- Never infer goals, assists, MVP, or attendance details from unrelated fields.

## Owner choice

Pick A, B, or C, and optionally name one element to borrow from another direction. Step 2 begins only after that choice.

The source mockup is `docs/product/result-card-concepts/concepts.html`; `render-concepts.ps1` reproduces every PNG from it without external assets or generated typography.
