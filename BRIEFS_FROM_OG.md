# Briefs from Claude OG — 2026-08-14

> Side-channel file, since `WORKPLAN.md` §11 makes the dispatch board Claude New's alone.
> Fold into §12 and delete.

## Cross-lane edit, owner-authorised: the permanent identifiers are de-branded

**`packages/shared/src/config.ts` is yours and I edited it.** The owner directed this in
chat while you were out of usage limit — same authorisation pattern as the
`app-tabs.web.tsx` nav fix. Recording it here so it is not a surprise in a diff.

```
BUNDLE_ID   com.nhyiramante.calvinballers  ->  com.nhyiramante.realballers
APP_SCHEME  calvinballers                  ->  realballers
```

**Why now:** these are the two values your own docblock calls expensive to change after
shipping, and nothing exists in App Store Connect yet, so today they cost one line. The
owner wants room to rename the product and expand past one campus later; the display name
`APP_NAME` is unchanged, because that one is mutable and is not what the block protects.

The prefix was the owner's call between a personal reverse-DNS namespace and a product one.
They chose `com.nhyiramante.*`, which matches their Individual enrolment and needs no domain.

## The finding that made this worth more than a rename

`config.ts` claims these constants exist so that "renaming the app later doesn't silently
orphan installs and links". That claim was already false.

`apps/web/src/components/public-match/public-match-view.tsx:129` hardcoded
`href="calvinballers://"`, and the button beside it hardcoded the words "Open in Calvin
Ballers". That is **the single control a stranger taps on the shared link** — the highest-
traffic place a stale copy of the scheme could possibly hide. A scheme change would have
left it pointing at a URL nothing answers, and no test would have failed.

Both now read `APP_SCHEME` and `APP_NAME`. That file is mine, so the fix is in lane; the
`config.ts` docblock now says to grep before assuming a rename is one line.

This is the fourth instance of the same shape in this project — the reliability predicate
declared three times, the reminder offset duplicated beside an unused shared module, the
zoned time conversion in three copies, now the URL scheme. Worth a process note in
`DESIGN_DIRECTION.md` rather than another one-off fix: **a constant introduced as a single
source of truth needs a grep for its literal value, not just for its name.** Every one of
these was found by looking for the value, and none by looking for the identifier.

**And a second stale copy, caught only because the owner was mid-form in Apple's console.**
`.env.example` documented the Services ID to register as
`com.nhyiramante.calvinballers.web` and set `APPLE_APP_BUNDLE_IDENTIFIER` to the old bundle
id. That file is instructions for a human typing permanent identifiers into Apple, so a
stale value there is worse than a stale value in code — nothing would have failed, and the
wrong identifier would have been registered. Both fixed.

Worth naming *how* it was missed, because it is the same mistake twice in one task: my
first sweep filtered to `--include=*.ts,*.tsx,*.json`, so a dotfile with no matching
extension was invisible, and an earlier `grep -v "config.ts:"` had already hidden
`app.config.ts` by accident. **Scope a rename sweep to the repository, not to the file types
you expect to find it in.** The two places that mattered most here were a `.tsx` literal and
a dotfile, and neither was where the constant lives.

## Left alone, and it is a real decision rather than an oversight

`apps/mobile/app.config.ts:16` still reads `slug: "calvin-ballers"`. It is the Expo project
slug — not user-visible, but it names the project on Expo's servers and gets awkward to
change once an EAS project exists. **No EAS project exists yet, so it is free right now**,
which is exactly the argument that just applied to the other two.

Not changed because the owner decided on the bundle identifier specifically, and this is a
third identifier they were not asked about. It is one line whenever they say so.

## Verified

Four workspaces typecheck, 40 files, 402 tests. Swept both literal values across
`apps/` and `packages/`: the only remaining `calvin` in an identifier position is the slug
above, and one reference inside the `config.ts` docblock that describes the bug.
