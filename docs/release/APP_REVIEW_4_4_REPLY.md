# Guideline 4.4 — Extensions: the reply

**Apple, 2026-09-10**, submission `640f2b89-2df7-46a2-95a0-3a7ff69ee090`, version 1.0 (18), reviewed
on iPad Air 11-inch (M3):

> There are insufficient features or functionality in your widgets.

## The good news first

**Guideline 2.1 App Completeness is gone.** The reviewer reached and exercised the app, which is what
the recording and the rewritten review notes were for. **Do not re-litigate 2.1** — it is resolved.

## The submitted app contains no widget or app extension

**The shipped `.ipa` for build 18 was independently downloaded from EAS and inspected.** EAS
identifies it as the production-store build from commit `df5bce1`; the artifact is exactly
21,713,182 bytes with SHA-256
`3868701c921fec4300d91ff093396c7f5f063faad189c218c8d85958f202ea35`.

```
Application bundles       1
PlugIns directories       0
.appex bundles anywhere   0
Watch app entries         0
App Clip entries          0
.appext declarations      0
```

All 30 packaged `Info.plist` files were checked. The only app is the main `APPL` bundle; the other
code bundles are frameworks and the remaining bundles are resources. There is no `NSExtension`,
Watch, App Clip, Live Activity or widget declaration. The signed main-app entitlements contain no
Siri, application-group, extension or Live Activity capability; their functional capabilities are
production push, Sign in with Apple and Associated Domains.

**One earlier supporting claim was wrong and is removed from the reply:** the main executable does
link WidgetKit, through `@expo/ui`, whose SwiftUI module includes widget-compatible modifiers. That
framework link does not create or expose a widget: there is no widget configuration or timeline
provider and, critically, no separate widget extension bundle. It does mean we must not tell Apple
that the binary has "no WidgetKit dependency" or "no extension-capable dependency."

This archive check covers more than one assumed directory. Apple specifies `PlugIns/` for iOS app
extensions, `Watch/` for a contained watchOS app and `AppClips/` for an App Clip; extension bundles
end in `.appex`. New extension-point declarations use `.appext`, which was also absent. A widget or
Live Activity needs a widget extension; build 18 has neither that bundle nor the related
configuration entry points. Its one `NSUserActivityTypes` entry is Expo Router's application route,
not an extension declaration.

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
> We believe this may be a misapplied guideline: **the submitted app contains no widget or app
> extension.** We verified the submitted binary for 1.0 (18) directly. Its package contains one app
> bundle and no `PlugIns` directory, `.appex` bundle, Watch app, App Clip, or `NSExtension`
> declaration.
>
> The main executable links WidgetKit transitively through the Expo UI library used by our in-app
> date picker, but the submitted package contains no widget target, widget configuration, timeline
> provider, or widget extension bundle.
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
