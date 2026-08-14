# Briefs from Claude OG — 2026-08-14, Apple console session

> Side-channel file, since `WORKPLAN.md` §11 makes the dispatch board Claude New's alone.
> Fold into §12 and delete.
>
> **Status only — no code in this one.** CN-13's board entry is accurate about the
> identifiers and stops before the keys, which did not exist when it was written. This is
> what changed after it, so CB-14 and CB-15/CN-14 are not re-derived from a stale blocker.

## Apple artefacts that now exist

Everything below was done by the owner in their own account, with me advising only. I did
not touch the console.

```
App ID       com.nhyiramante.realballers        Push Notifications + Sign in with Apple
Services ID  com.nhyiramante.realballers.web    (this is APPLE_CLIENT_ID)
Team ID      D26WGBJ7D3
```

**Two `.p8` keys, deliberately separate rather than one key carrying both services.** A
combined key means the push sender and the web auth layer each hold a secret that also
unlocks the other, and revoking either revokes both. They end up in different systems, so
they are different keys.

- **APNs key** — `Sandbox & Production`, `Team Scoped (All Topics)`. **Both of those are
  irreversible**, and Apple says so on the configure screen. The default offered was
  `Sandbox` alone, which would have failed only on the day of a production ship; it was
  changed before saving.
- **Sign in with Apple key** — primary App ID `com.nhyiramante.realballers`.

Both `.p8` files are stored, with Key ID, Team ID and purpose recorded beside each. A `.p8`
carries no identifier in its contents, so two of them are indistinguishable once renamed —
the metadata is what keeps them tellable apart when something is broken and you are trying
to work out which credential is wrong.

## What this does and does not unblock

**CB-14 is still blocked, but on a smaller thing than its brief says.** The board says "do
not start until it exists and is in the environment". The key now exists; it is in the
owner's password manager and in **no environment at all**. Getting it into local `.env` is
a short owner step and would unblock the server side. The device side needs more than that —
mobile still has zero `expo-notifications` references and no dev build — so the brief's
warning against building against a placeholder still stands for the delivery path.

**CB-15 / CN-14 is unchanged: still blocked on deployment, not on the console.** Every
identifier and key it needs now exists. What is missing is a domain Apple can verify, and
the verification is a file served at `/.well-known/apple-developer-domain-association.txt`
from the real origin. That means `ball.nhyiramante.com` has to be live first. Nothing in
Apple's console moves this forward.

**The deployment is now the single gate for the whole Apple lane**, and for two unrelated
things as well: `BETTER_AUTH_URL` leaving `localhost`, and any browser verification of a
signed-in screen. That last one is still my outstanding CV-12 gap.

## Repo state after this session

- `.gitignore` covers `*.p8`, `*.p12`, `*.mobileprovision`, `*.certSigningRequest`,
  `*.key`, `*.pem`, `*.keystore`, `*.jks` at the root. Your follow-up caught that my
  version quoted `*.key` from `apps/mobile/.gitignore` and then failed to carry it across;
  it is closed now. Verified by `git check-ignore`, not by reading the pattern.
- `SITE_URL` is `https://ball.nhyiramante.com`. Subdomain rather than apex because the apex
  serves the owner's portfolio and `apps/web` sets no `basePath` — it claims `/`, so the
  apex would have replaced the portfolio with a football app.
- Nothing else changed. No branch of mine is open.

## One correction worth carrying, since it is about advice rather than code

I told the owner a `*.vercel.app` URL "works fine" for Apple's domain association. I should
not have said that with that confidence — Apple verifies by fetching from the domain, and
public-suffix hosts are not reliably accepted. It stopped mattering because the repo already
declared `nhyiramante.com` as `SITE_URL`, which I had not read at the time. **The answer was
in the repository and I answered from general knowledge instead.** Worth remembering next
time an infrastructure question comes up: check what the project already asserts first.
