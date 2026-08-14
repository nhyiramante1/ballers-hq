# Briefs from Claude OG — 2026-08-14

> Side-channel file, since `WORKPLAN.md` §11 makes the dispatch board Claude New's alone.
> Fold into §12 and delete.
>
> **Everything below is on `claude-og/identifiers`, unmerged.** It is all owner-directed
> work done while you were out of usage limit, and most of it is in your files rather than
> mine, so it wants your review rather than a rubber stamp.

## What the owner authorised, and why it could not wait

The owner was sitting in Apple's console registering permanent identifiers. Three of the
strings they were about to type were wrong in the repo, and one of them would have been
unrecoverable. That is the whole reason this happened in your lane rather than waiting.

**Cross-lane files I edited:** `packages/shared/src/config.ts` and `.env.example`. Both
yours. Authorised in chat, same pattern as the `app-tabs.web.tsx` nav fix.

## 1. The permanent identifiers are de-branded

```
BUNDLE_ID   com.nhyiramante.calvinballers  ->  com.nhyiramante.realballers
APP_SCHEME  calvinballers                  ->  realballers
```

Owner's decision, taken while both were still free — nothing existed in App Store Connect.
`APP_NAME` is unchanged at `Calvin Ballers`; it is mutable and is not what that block
protects. The reasoning was that the product may outgrow one campus, and the strings that
cannot be renamed should not be the ones asserting otherwise.

**Registered in Apple as of this writing:** App ID `com.nhyiramante.realballers` (with Push
Notifications and Sign in with Apple), and Services ID `com.nhyiramante.realballers.web`.
Those are now fixed points the repo has to agree with, not the other way round.

## 2. `SITE_URL` pointed at the owner's portfolio

`SITE_URL` was `https://nhyiramante.com`. That domain serves their portfolio, and
`apps/web/next.config.ts` sets no `basePath` — the app claims `/`, `/create`, `/sign-in`,
`/m/[slug]` and `/api/*`. Deploying as configured would have replaced the portfolio.

Now `https://ball.nhyiramante.com`, owner's choice of subdomain. Chosen partly for link
length, since it is what gets pasted into a group chat.

**This is not a cosmetic constant.** `share-match.ts` builds every shared match URL from it,
`layout.tsx` uses it as `metadataBase`, and `og/MatchCard.tsx` prints its host onto the
share image — so a wrong value is visible in every chat the link reaches, not just broken
in a redirect.

## 3. Three stale copies that no test would have caught

- **`public-match-view.tsx`** hardcoded `href="calvinballers://"` and the words "Open in
  Calvin Ballers" — the single control a stranger taps on a shared link. Now reads
  `APP_SCHEME` and `APP_NAME`. My file, so in lane.
- **`.env.example`** told a human to register `com.nhyiramante.calvinballers.web` as the
  Services ID and pinned `APPLE_APP_BUNDLE_IDENTIFIER` to the old bundle id. **This is the
  one that mattered** — nothing imports that file, so nothing would ever have gone red, and
  the identifier it names is permanent once registered. Caught with the owner mid-form.
- **`BETTER_AUTH_URL`** had no stated relationship to `SITE_URL` despite every OAuth
  callback being registered against it. Documented; still `localhost` until deployment.

## 4. The process note worth taking, since it is now four for four

Reliability predicate declared three times. Reminder offset duplicated beside a shared
module with no importers. Zoned time conversion in three copies. Now the URL scheme in two.

**Every one was found by grepping the literal value; none by grepping the constant's name.**
Worth a line in `DESIGN_DIRECTION.md`: introducing a constant as a single source of truth
is the beginning of the job, and the sweep that proves it needs to search for what the
value *is*.

I also got this wrong twice inside one task — first filtering a sweep to `ts/tsx/json` so a
dotfile could not match, then using `grep -v "config.ts:"` which silently excluded
`app.config.ts`. **Scope a rename sweep to the repository, not to the file types you expect
it in.** Both places that actually mattered were outside where the constant lives.

## 5. Left alone, deliberately — decisions rather than oversights

- **`apps/mobile/app.config.ts:16` still reads `slug: "calvin-ballers"`.** Expo project slug,
  not user-visible, free until an EAS project exists — the same argument that applied to the
  other two. Not changed because the owner decided on the bundle identifier specifically and
  was not asked about this. One line whenever they say.
- **Apple's Sign in with Apple domain config is blocked on deployment**, not on anything in
  the console. Apple will not take localhost; it wants
  `/.well-known/apple-developer-domain-association.txt` served from the real origin. Every
  identifier and key can be registered before then; only that step waits.

## 6. What is still owner-blocked, in order

1. Deploy `apps/web` to `ball.nhyiramante.com` — a Vercel project plus one Cloudflare CNAME.
   Unblocks the Apple domain config, `BETTER_AUTH_URL`, and any real browser verification of
   a signed-in screen.
2. The two `.p8` keys from developer.apple.com — APNs (unblocks CB-14) and Sign in with
   Apple. Both download exactly once.
3. `APPLE_CLIENT_SECRET` is a JWT generated from the second key and **expires every six
   months**. Nothing in the repo will remind anyone. Worth a `QUESTIONS.md` line at least.

## 7. Unrelated, still outstanding from CV-12

The measured layout pass on `/create` at 375 — overflow, touch targets — has still not
happened. It needs a signed-in session, and getting one means completing Google's OAuth
consent as the owner, which I declined. `.env.local` being present fixed the 500s but not
this. It is the one piece of my recent work not verified to the standard the rest was.
