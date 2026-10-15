Status: ready for review

# Home wide next-match card

## Boundary

- Branch: `codex-og/home-wide-card`
- Base: `origin/feature/matchday@5d6012bd`
- Scope: app JavaScript/TypeScript, focused tests, this evidence record, and local fictional-demo captures only.
- Wide web Home places the lineup pitch beside the existing matchup and turnout information.
- The left side adds three time-sensitive essentials from data Home already owns: check-in state,
  the viewer's answer, and readiness (`N more needed` or `Match is on`).
- The answer row provides compact In/Out changes while the match accepts actions. A host choosing
  Out opens the match instead, preserving the existing handoff requirement.
- Narrow web and native phones retain the existing stacked next-match card with no extra essentials.
- Squad's use of `SquadNextMatch` also remains stacked; only Home explicitly opts into the wide form.

The wide card uses separate summary, RSVP, and pitch controls. This is deliberate: the first real
browser pass caught the invalid alternative, where the RSVP buttons were nested inside the card's
own web button. The final render has no nested-button warning.

## Visual evidence

- [1440 × 900 wide Home](../release/evidence/home-wide-card/home-1440.png)
- [375 × 812 narrow Home](../release/evidence/home-wide-card/home-375.png)

The 1440 capture shows all seven Riverside players including the goalkeeper, the entire next-match
card, and the right context rail without horizontal overflow. The 375 capture retains the existing
stacked card; the wide essentials do not render there.

## Validation

- `apps/mobile/src/screen-tests/reachability.test.tsx`: **21/21 passed**.
- Mobile TypeScript check: passed (`tsc --noEmit`).
- `git diff --check`: passed.
- Real Expo web render inspected at 1440 × 900 and 375 × 812 with fictional demo data.
- No server, contract, schema, migration, dependency declaration, native configuration, production
  data, deployment, feature branch, or `main` branch changed.

The author did not run the full release suite. The change is an app-only composition slice; the
review or merge seat retains the release gate.

Next owner: Claude OG, independent reviewer. Required reasoning: Sol Medium. Immediate next action:
review wide-only ownership, RSVP mutation behavior, and both captures. Following-stage blocker:
review acceptance before integration.
