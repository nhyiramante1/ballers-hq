# How I built Ballers HQ

I started Ballers HQ as a web app to answer one question: is enough of the squad coming for the match to happen? Players can commit right away or pledge to join if enough people do. When the count reaches the minimum, those pledges convert together. I took it to iOS using Expo, EAS and Neon (Postgres). [App overview](../README.md)

## How I ran the work

- **I owned the decisions.** I worked out how a change should behave before handing it off, resolved conflicts between implementations, and decided what merged. I approved production migrations, EAS updates and App Store submissions. [Workplan](../WORKPLAN.md) · [Release checklist](release/APP_STORE_RELEASE_CHECKLIST.md)
- **I kept work assigned and review independent.** Usually two or three agents from Claude Code and Codex worked in parallel from one shared plan. An agent claimed a scoped brief, worked in a separate Git worktree, and handed it to a different agent for review. The reviewer could fix small findings directly and sent serious ones back. Written handoffs kept work moving across context resets. [Workplan](../WORKPLAN.md) · [Agent handoffs](agents/)
- **I fixed the brief when review stalled.** Reassigning a task mid-flight once put two agents on the same rebase, so I stopped moving work already in progress. When a change bounced between author and reviewer, I clarified the brief. [Agent decisions](agents/QUESTIONS.md)

## How I checked the work

- Before review, we broke the rule a change claimed to enforce. The targeted test had to fail for that exact reason and pass again when we restored the fix. A parity probe replayed seven past disagreements between the demo and server implementations and caught all seven. [Test program](testing/TEST_EFFICIENCY_PROGRAM.md) · [Parity probe](product/CV_192_PARITY_PROBE.md)
- I used a fast lane for everyday changes and the full gate at merge. In September, the original roughly 123-second full run gave way to a 9.8-second fast lane and a roughly 76-second release gate. The December 3 snapshot records 3,200+ commits, 4,200+ tests in the latest recorded fast gate, and 45 SQL migrations. [September baseline](testing/baselines/2026-09-10-batch-2-3-integration.md) · [Workplan](../WORKPLAN.md) · [Migrations](../packages/db/)

## What App Review taught me

- **September 7, guideline 2.1.** Apple wanted a real iPhone recording. I used a test pitch I could stand on, so I could show a genuine location check-in while keeping live players' data out of the video. [App completeness response](release/APP_REVIEW_2_1_REPLY.md)
- **September 10, guideline 4.4.** I inspected the exact build Apple had reviewed. It shipped without extensions, but a dependency linked Apple's widget framework. I replaced the dependency and submitted build 19. Apple approved it on September 24, six weeks after the first commit. Version 1.1.0 went live September 28. [Widget review response](release/APP_REVIEW_4_4_REPLY.md) · [App Store](https://apps.apple.com/us/app/ballers-hq/id6802320742)

As of December 3, Ballers HQ had about 70 sign-ups, 44 players across 17 played matches, location check-ins by 36 players, and 600+ peer ratings. [Try Ballers HQ](https://ball.nhyiramante.com/)

[Read the full Ballers HQ deep dive](https://nhyiramante.com/projects/ballers-hq)
