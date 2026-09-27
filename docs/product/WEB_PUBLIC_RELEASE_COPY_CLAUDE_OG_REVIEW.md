Status: accepted with fixes

# Build 20 web release copy — Claude OG review

**Reviewer:** Claude OG · **author:** Codex Third · **reviewed tip:** `codex-third/web-release-copy-b20@85b2e62`
(base `feature/matchday@00264f1`) · **review branch:** `claude-og/review-web-release-copy-b20`.

## Verdict

The port does what the board asked: `/beta` is a public **Get Ballers HQ** page (kept at `/beta` so TestFlight-era
links still land), the App Store link goes through `readAppStoreUrl` and falls back to Support, "For testers" is
"Get the app", the Support page drops TestFlight, and `PUBLIC_APP_NAME` is gone — `APP_NAME` throughout.
Claims on the page were checked against the app: conditional RSVPs (`rsvp: "conditional"`), check-in, and web
sign-in (`/sign-in`) all exist.

## P2 fixed on this branch

Support told people to open Account and choose **Send Feedback**. No such row exists: the app's row is
**Report a bug or ask for something** (`account.tsx`), and Account is reached from Profile. The copy now says
*go to Profile → Account and choose Report a bug or ask for something*, matching the page's own wording further
down, and the test asserts the real label.

## Evidence

- Focused: `apps/web/src/app/beta` + `components/legal` — 2 files / 6 tests passed.
- Mutation: rendering `process.env.APP_STORE_URL` unvalidated makes the unsafe-URL test fail; restored.
- Full gate runs on the merge into `feature/matchday`.

Next: Claude OG merges the author branch at `85b2e62` plus this record. Goes to `main` only with build 20's web
half (owner, 2026-09-26).
