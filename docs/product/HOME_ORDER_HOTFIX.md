# #252 Home action and timeline ordering hotfix

Author Codex OG. Base `8ed9cd1d`; branch `codex-og/home-action-order-hotfix`.

Home ordering is now: rating notice, current match including its timeline, View match,
Share match, previous result artwork, that finished match's timeline, result sharing and
Call next one. With no upcoming match, the finished timeline still sits under its artwork.
Home supplies the timeline only to the banner with the same match id. The slot is outside
the artwork's match-open press target. Full and compact banner variants preserve that order.
No timeline lifecycle, refresh hook, match destination, share behavior or image size changed.

Focused 5 files / 54 tests and mobile TypeScript pass; diff hygiene passes. Regression tests
cover phone/wide current actions, View match destination, pending finished timeline with/without
upcoming, no duplicate timeline, and full/compact artwork-before-timeline-before-sharing order.

Actual Expo preview393px light/dark: current actions stay under its pitch/timeline; finished
timeline sits directly above Share result/link/Call next one. Four captures in
`assets/home-order-hotfix`. The fictional result-image endpoint in this adapter is unavailable;
captures show its full-size reserved box, not rendered artwork. Image rendering is unchanged.
Device verification remains the owner's after publishing; these are web captures.

Owner explicitly requests hotfix publication followed by independent review. Codex New reviews
after owner confirms publication, correcting any missed issue as a follow-up hotfix. No wake sent.
No new native dependency/configuration; native runtime must remain exact build20 `0b4273df…`,
resolved with the normal release checkout's OWN Expo Updates executable (not borrowed preview CLI).

Next owner: owner. Required reasoning: normal. Immediate next action: approve main push after
local validation, then publish app. Blocker: separate main-push confirmation and owner-controlled
EAS publication. Following owner: Codex New, high; review after publication, not before.
