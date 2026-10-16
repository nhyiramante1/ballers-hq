# Five-stage Home match timeline

Board #250. Author: Codex Third. Reviewer: Codex OG, high reasoning.
Branch `codex-third/home-timeline`, based on the pinned local #247 commit `7e31c4e8`.
Its main ancestor is `e3f6c966`, which already includes #245 author `59bf1a04`.

## Implementation

- Extracted the existing wide timeline into one `HomeMatchTimeline` component and
  pure `homeMatchTimeline` view-model. Both layouts consume the same five slots:
  Answer, Lock, Check-in, Full time, Ratings. No separate Kickoff slot remains.
- Phone Home opts into the timeline underneath its actual lineup, inside the
  `SquadNextMatch` card. Other phone Squad callers retain their previous layout.
  Wide Home retains its existing details-column placement.
- The phone match-open button no longer wraps the timeline. Its five accessible
  groups announce the label, lifecycle state and detail instead of relying on dot
  colour alone. Done has a checkmark; a missed attendance step has a cross.
- Server lifecycle/viewer evidence drives completion. A scheduled clock alone
  cannot complete Full time or Ratings. Submitted ratings remain current until
  actual reveal. A future reveal timestamp is not completion; old payloads can
  supply actual revealed rating/MVP outcomes instead of a timestamp.
- Answered/out, unanswered, conditional and waitlisted viewers are distinguished;
  missing attendance is not silently marked done. Check-in opening/closing uses
  the existing shared timing constants, actual end and lineup grace rule, not a
  stale `canCheckIn` flag. The check-in grace action may overlap the rating window;
  both open stages can be current, without claiming either is completed.
- Home refreshes lifecycle data every 30 seconds while focused and foregrounded,
  with overlapping polls suppressed. Timers/listeners are cleaned up on blur;
  app resume refreshes immediately. No polling is needed for only cancelled,
  draft, already-revealed or archived matches. A clock still expires old notices.

## Finished-match reachability and scope

`orderMatches` intentionally removes completed/settled matches. Simply adding a
timeline to that hero would therefore make Full time and Ratings unreachable.
The small Home-route insertion is documented on #250 before implementation:

- Keep #247's ratings action -> upcoming match -> previous result ordering.
- Give the latest finished match a named, standalone instance of the same
  timeline immediately before the previous result, after the upcoming hero if
  there is one. It also appears in the no-upcoming path.
- Bound this finished timeline to the existing 48-hour Home reveal window, from
  actual reveal where available, otherwise from the match end. It does not keep
  the entire historical match list on Home.

No marker-content, home-reveal-notice, poster, server, native configuration,
dependency or schema changes. No second lifecycle model or preview route ships.

## Verification

- Focused lifecycle, component, Home reachability and refresh tests: 5 files,
  46 tests passed.
- All mobile tests: 151 files, 1,255 tests passed. Mobile TypeScript passed.
- Final iOS JavaScript/Hermes export passed after removing the temporary Metro
  override. No native binary was built or published.
- Collection parity: 419 files. `git diff --check` passed.
- Actual Expo Home at 393 pixels in light/dark: check-in, live, completed/rating
  window and revealed states. Populated fictional lineup uses the real app pitch
  and card, not a mockup. Wide Home is also captured in both themes.
- Real running Home advances live -> completed -> revealed by its refresh timer
  without navigation. Browser captures have no horizontal overflow or page errors.
- Assets: [assets/home-timeline](assets/home-timeline), including complete Home
  viewport captures and legible timeline crops. The demonstration API adapter,
  browser driver and temporary Metro override are local QA only, not product code.
  Result images use #247's existing renderer evidence as intercepted local fixtures.

These are Expo web captures of the actual native-shared Home components, not
on-device VoiceOver/TalkBack or physical-device screenshots. Those remain device
acceptance checks. The integration seat owns the combined main test gate.

Next owner: Codex OG. Required reasoning: high. Immediate next action: review the
exact author tip against `7e31c4e8`, including Home-route insertion, two-match
placement, lifecycle boundaries and screenshots. Codex New must review material
OG-authored integration fixes. Blockers before integration/publication: independent
acceptance, owner visual acceptance and separate main/production publication
confirmation. No production merge, deployment or app update is performed here.
