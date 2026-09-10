# Guideline 4.4 — Extensions: the reply

**Apple, 2026-09-10**, submission `640f2b89-2df7-46a2-95a0-3a7ff69ee090`, version 1.0 (18), reviewed
on iPad Air 11-inch (M3):

> There are insufficient features or functionality in your widgets.

## The good news first

**Guideline 2.1 App Completeness is gone.** The reviewer reached and exercised the app, which is what
the recording and the rewritten review notes were for. **Do not re-litigate 2.1** — it is resolved.

## The app has no widgets, and this is verified rather than remembered

**The shipped `.ipa` for build 18 was downloaded and inspected:**

```
PlugIns/*.appex    0
Watch app entries  0
```

**Zero app extensions of any kind.** The repository agrees: no `ios/` directory, no `NSExtension`
key, no WidgetKit dependency, no Live Activity, no widget config plugin. The only extension-capable
dependency is `expo-notifications`, which ships no extension in this build.

**So 4.4 cannot apply.** There is no widget to add features to.

## Do not build a widget

**Building one would spend a week satisfying a guideline that does not apply to this binary**, and
would add a surface with no product reason to exist. A widget for this app would be a real feature
decision — *"what does a pickup-football squad want at a glance?"* — not a compliance chore.

## Reply in Resolution Center. Do not upload a new build

**There is nothing to fix, so a new build would restart the queue for no reason** — and while the
reply is pending, build 18 remains the binary under consideration, so the
`SAFE_WHILE_18_IN_REVIEW.md` rules still stand unchanged.

### Draft — paste into Resolution Center

> Thank you for the review.
>
> We believe this may be a misapplied guideline: **this app contains no widgets and no app
> extensions of any kind.** We verified the submitted binary for 1.0 (18) directly — it contains no
> `PlugIns` directory and no `.appex` bundles — and the project has no WidgetKit target, no
> extension dependency, and no widget configuration.
>
> Could you let us know which widget was observed during review, or confirm whether this message was
> intended for a different submission? We are glad to provide any build details, entitlements, or a
> screen recording that would help.
>
> We would also welcome confirmation that the Guideline 2.1 issue from the previous review is now
> resolved, since the reviewer was able to access and exercise the app.

**Ask, do not argue.** A reviewer who mis-selected a guideline needs an easy correction, not a
rebuttal — and asking which widget they saw is the question that resolves it either way.

## The iPad angle, since the review device was one

`app.config.ts` sets `supportsTablet: false`, so the app runs in iPhone compatibility mode on iPad.
**That is permitted and is not a 4.4 issue** — a broken control would return as 2.1 or 4.0.

**Still worth testing on the owner's iPad**, because the reviewer is evidently using one and the next
rejection may cite what they see there. **Not a blocker for this reply.**
