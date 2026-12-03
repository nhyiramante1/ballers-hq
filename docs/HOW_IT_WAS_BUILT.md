# How Ballers HQ was built

Ballers HQ started as a web app for a problem I knew firsthand. A campus football match can fall apart when no one wants to commit before they know who else is coming. In Ballers, players can pledge to join if enough people do. When the turnout reaches the minimum, those pledges become commitments together.

## One shared plan, independent review

I owned product decisions, architecture, and release approvals. I set the work in one shared plan and used Claude Code and Codex to work in parallel on scoped changes. Each change was reviewed by an agent other than the one that wrote it. The reviewer checked behavior and evidence before I made the release decision. [Shared workplan](../WORKPLAN.md)

I required tests to demonstrate that they could catch the failure a change claimed to fix. For a mutation replay, we temporarily removed a rule or reintroduced the old behavior, checked that the targeted test failed, restored the implementation, and checked that it passed. One parity probe replayed seven past divergences and caught all seven. [Testing program](testing/TEST_EFFICIENCY_PROGRAM.md)

## Faster feedback and an iOS release

The original August test run took about 123 seconds. By September 10, the fast lane took 9.8 seconds and the release gate took about 76 seconds. Those timings describe that September suite. The December 3 snapshot recorded 3,200+ commits, 45 SQL migrations, and a latest recorded fast gate with 4,200+ tests. [September timing evidence](testing/baselines/2026-09-10-batch-2-3-integration.md)

I built on my TypeScript and web experience and learned Expo, EAS, and Postgres as I brought the app to iOS. The first App Store approval came six weeks after the first commit. During review, I responded to an app-completeness request under guideline 2.1 and a widget question under 4.4. We checked the submitted build and confirmed it shipped without a widget extension. Build 19 was approved on September 24, 2026. Version 1.1.0 went live on September 28. [App completeness response](release/APP_REVIEW_2_1_REPLY.md) · [Widget review response](release/APP_REVIEW_4_4_REPLY.md) · [App Store listing](https://apps.apple.com/us/app/ballers-hq/id6802320742)

As of December 3, Ballers HQ had about 70 sign-ups, 44 players across 17 played matches, location check-ins by 36 players, and 600+ peer ratings. [Ballers HQ web app](https://ball.nhyiramante.com/)
